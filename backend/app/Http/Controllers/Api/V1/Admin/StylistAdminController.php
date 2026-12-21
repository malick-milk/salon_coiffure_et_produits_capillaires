<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Service;
use App\Models\Stylist;
use App\Models\StylistTimeOff;
use App\Notifications\BookingReassigned;
use App\Support\Notify;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection as BaseCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * COIFFEUSES (maquette validée le 20 décembre 2026), permission stylists.manage : gérante et manager.
 * - « Sur le site » : visible ou masquée (is_active). Masquée = jamais proposée à la réservation.
 * - « Déclarer une absence » : le motif reste dans l'ERP ; la réservation bloque ces jours-là
 *   (AvailabilityService lit stylist_time_off), et la coiffeuse revient seule après la date de fin.
 *   Une absence « du 2 au 4, de 9 h à 12 h » = 3 lignes d'un même lot (batch), affichées et retirées ensemble.
 * - Les rendez-vous déjà pris pendant l'absence ne sont PAS annulés tout seuls : on les confie à une autre
 *   coiffeuse libre (reassign, la cliente est prévenue) ou on les annule par le circuit habituel (la cliente est prévenue).
 */
class StylistAdminController extends Controller
{
    public const REASONS = ['sick', 'leave', 'training', 'other'];

    /** Durée à partir de laquelle la coiffeuse est cachée du site (même règle que SalonController::stylists) */
    private const HIDE_FROM_MINUTES = 24 * 60;

    public function index(): JsonResponse
    {
        $stylists = Stylist::query()->with('services:id,name')->orderBy('display_name')->get();
        $timeOff = StylistTimeOff::query()->where('ends_at', '>', now())->orderBy('starts_at')->get();
        $conflicts = $this->conflicts($timeOff);
        // Tout ce qu'il faut pour savoir qui est libre, chargé en 2 requêtes (pas une par coiffeuse et par rendez-vous)
        $busy = $conflicts->isEmpty() ? new Collection : Booking::query()->active()
            ->where('ends_at', '>', $conflicts->min('starts_at'))->where('starts_at', '<', $conflicts->max('ends_at'))->get(['id', 'stylist_id', 'starts_at', 'ends_at']);
        $servicesTotal = Service::query()->active()->count();

        return response()->json(['data' => $stylists->map(function (Stylist $s) use ($timeOff, $conflicts, $busy, $stylists, $servicesTotal) {
            $own = $timeOff->where('stylist_id', $s->id);
            $hiddenNow = $own->contains(fn (StylistTimeOff $t) => $t->starts_at->lte(now()) && $t->starts_at->diffInMinutes($t->ends_at) >= self::HIDE_FROM_MINUTES);

            return [
                'id' => $s->id,
                'display_name' => $s->display_name,
                'is_active' => $s->is_active,
                'services' => $s->services->pluck('name')->values(),
                'services_total' => $servicesTotal,
                'absent_now' => $hiddenNow, // absente toute la journée en ce moment : cachée du site
                'absences' => $own->groupBy(fn (StylistTimeOff $t) => $t->batch ?? 'id-'.$t->id)
                    ->map(fn (BaseCollection $lot) => $this->absenceRow($lot))->sortBy('from')->values(),
                'bookings_to_handle' => $conflicts->where('stylist_id', $s->id)->values()
                    ->map(fn (Booking $b) => $this->bookingRow($b, $stylists, $timeOff, $busy))->values(),
            ];
        })]);
    }

    /** « Visible / Masquée » sur le site */
    public function update(Request $request, Stylist $stylist): JsonResponse
    {
        $data = $request->validate(['is_active' => ['required', 'boolean']]);
        $stylist->update($data);
        activity('stylists')->performedOn($stylist)->causedBy($request->user())->withProperties(['attributes' => $data])->event('updated')->log('stylist visibility');

        return response()->json(['data' => ['id' => $stylist->id, 'is_active' => $stylist->is_active]]);
    }

    /** « Enregistrer l'absence » : du … au … (inclus), toute la journée ou de … à … */
    public function storeAbsence(Request $request, Stylist $stylist): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', Rule::in(self::REASONS)],
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
            'all_day' => ['required', 'boolean'],
            'start_time' => ['exclude_if:all_day,true', 'required', 'date_format:H:i'],
            'end_time' => ['exclude_if:all_day,true', 'required', 'date_format:H:i', 'after:start_time'],
        ]);
        if (Carbon::parse($data['from'])->diffInDays(Carbon::parse($data['to'])) > 366) {
            throw ValidationException::withMessages(['to' => 'Une absence dure au plus un an.']);
        }

        // « de 9 h à 12 h » sur plusieurs jours = une ligne par jour (le site bloque ces heures chaque jour)
        $periods = $data['all_day']
            ? [[Carbon::parse($data['from'])->startOfDay(), Carbon::parse($data['to'])->addDay()->startOfDay()]]
            : collect(Carbon::parse($data['from'])->daysUntil(Carbon::parse($data['to'])->addDay(), 1))
                ->filter(fn ($d) => $d->lt(Carbon::parse($data['to'])->addDay()))
                ->map(fn ($d) => [Carbon::parse($d->toDateString().' '.$data['start_time']), Carbon::parse($d->toDateString().' '.$data['end_time'])])->values()->all();
        $lastEnd = $periods[count($periods) - 1][1];
        if ($lastEnd->lte(now())) { // l'heure compte : « aujourd'hui de 0 h à 1 h » déclaré à 23 h 40 est déjà fini
            throw ValidationException::withMessages(['to' => 'Cette absence est déjà terminée.']);
        }

        $batch = (string) Str::uuid();
        $created = DB::transaction(function () use ($stylist, $periods, $data, $batch, $request) {
            Stylist::query()->whereKey($stylist->id)->lockForUpdate()->first(); // deux clics simultanés passent l'un après l'autre
            $overlap = $stylist->timeOff()->where(function ($q) use ($periods) {
                foreach ($periods as [$start, $end]) {
                    $q->orWhere(fn ($w) => $w->where('starts_at', '<', $end)->where('ends_at', '>', $start));
                }
            })->orderBy('starts_at')->first();
            if ($overlap) {
                throw ValidationException::withMessages(['from' => "{$stylist->display_name} a déjà une absence le {$overlap->starts_at->format('d/m/Y')} : retirez-la ou choisissez d’autres dates."]);
            }

            return collect($periods)->map(fn ($p) => $stylist->timeOff()->create([
                'starts_at' => $p[0], 'ends_at' => $p[1], 'reason' => $data['reason'], 'created_by' => $request->user()->id, 'batch' => $batch,
            ]));
        });
        activity('stylists')->performedOn($stylist)->causedBy($request->user())
            ->withProperties(['attributes' => ['from' => $data['from'], 'to' => $data['to']]])->event('absence_created')->log('stylist absence');

        return response()->json(['data' => $created->map(fn (StylistTimeOff $t) => $this->absenceRow(collect([$t])))->values()], 201);
    }

    /** Retirer une absence (elle revient plus tôt, ou erreur de saisie) : toute la déclaration, tous ses jours */
    public function destroyAbsence(Request $request, StylistTimeOff $absence): Response
    {
        activity('stylists')->performedOn($absence->stylist)->causedBy($request->user())->event('absence_deleted')->log('stylist absence');
        $absence->batch
            ? StylistTimeOff::query()->where('stylist_id', $absence->stylist_id)->where('batch', $absence->batch)->delete()
            : $absence->delete();

        return response()->noContent();
    }

    /** « Confier à … » : le rendez-vous passe à une autre coiffeuse libre à la même heure */
    public function reassign(Request $request, string $reference): JsonResponse
    {
        $data = $request->validate(['stylist_id' => ['required', 'integer', Rule::exists('stylists', 'id')->whereNull('deleted_at')]]);
        $booking = Booking::query()->where('reference', $reference)->active()->firstOrFail();
        if ($booking->starts_at->lte(now())) {
            throw ValidationException::withMessages(['stylist_id' => 'Ce rendez-vous est déjà passé.']);
        }
        if ($booking->stylist_id === (int) $data['stylist_id']) {
            throw ValidationException::withMessages(['stylist_id' => 'Ce rendez-vous est déjà confié à cette coiffeuse.']);
        }

        try {
            DB::transaction(function () use ($booking, $data, $request) {
                $target = Stylist::query()->with('services:id')->whereKey($data['stylist_id'])->lockForUpdate()->firstOrFail();
                if (! $this->isFree($target, $booking)) {
                    throw ValidationException::withMessages(['stylist_id' => "{$target->display_name} n’est pas libre à cette heure-là."]);
                }
                $from = $booking->stylist_id;
                $booking->update(['stylist_id' => $target->id]);
                activity('bookings')->performedOn($booking)->causedBy($request->user())
                    ->withProperties(['old' => ['stylist_id' => $from], 'attributes' => ['stylist_id' => $target->id]])->event('reassigned')->log('booking reassigned');
            });
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['stylist_id' => 'Ce créneau vient d’être pris par une autre réservation.']);
        }
        // La cliente est prévenue (e-mail, SMS, cloche de son espace) : elle sait qui la coiffera (décision du 21 décembre 2026)
        Notify::customer($booking->loadMissing('customer')->customer, new BookingReassigned($booking->fresh(['stylist'])));

        return response()->json(['data' => ['reference' => $booking->reference, 'stylist_id' => $booking->stylist_id]]);
    }

    /**
     * Rendez-vous actifs (en attente ou confirmés) qui tombent pendant une absence à venir ou en cours
     *
     * @param  Collection<int, StylistTimeOff>  $absences
     * @return Collection<int, Booking>
     */
    private function conflicts(Collection $absences): Collection
    {
        if ($absences->isEmpty()) {
            return new Collection;
        }

        return Booking::query()->active()->with(['customer', 'service.stylists:id'])->where('starts_at', '>=', now())
            ->where(function ($q) use ($absences) {
                foreach ($absences as $t) {
                    $q->orWhere(fn ($w) => $w->where('stylist_id', $t->stylist_id)->where('starts_at', '<', $t->ends_at)->where('ends_at', '>', $t->starts_at));
                }
            })->orderBy('starts_at')->get();
    }

    /** Une coiffeuse peut reprendre ce rendez-vous : visible, fait la prestation, ni absente ni occupée (vérifié en base, sous verrou) */
    private function isFree(Stylist $s, Booking $b): bool
    {
        return $s->is_active
            && $s->services->contains('id', $b->service_id)
            && ! $s->timeOff()->where('starts_at', '<', $b->ends_at)->where('ends_at', '>', $b->starts_at)->exists()
            && ! Booking::query()->active()->where('stylist_id', $s->id)->whereKeyNot($b->id)
                ->where('starts_at', '<', $b->ends_at)->where('ends_at', '>', $b->starts_at)->exists();
    }

    /**
     * Une déclaration d'absence (une ou plusieurs lignes du même lot), telle que la gérante l'a saisie
     *
     * @param  BaseCollection<int, StylistTimeOff>  $lot
     * @return array<string, mixed>
     */
    private function absenceRow(BaseCollection $lot): array
    {
        /** @var StylistTimeOff $first */
        $first = $lot->sortBy('starts_at')->first();
        /** @var StylistTimeOff $last */
        $last = $lot->sortBy('starts_at')->last();
        $allDay = $first->starts_at->format('H:i') === '00:00' && $last->ends_at->format('H:i') === '00:00';

        return [
            'id' => $first->id, 'reason' => $first->reason, 'all_day' => $allDay,
            'from' => $first->starts_at->toDateString(),
            'to' => ($allDay ? $last->ends_at->copy()->subDay() : $last->ends_at)->toDateString(), // « au » inclus
            'start_time' => $allDay ? null : $first->starts_at->format('H:i'),
            'end_time' => $allDay ? null : $first->ends_at->format('H:i'),
        ];
    }

    /**
     * @param  Collection<int, Stylist>  $stylists
     * @param  Collection<int, StylistTimeOff>  $timeOff
     * @param  Collection<int, Booking>  $busy
     * @return array<string, mixed>
     */
    private function bookingRow(Booking $b, Collection $stylists, Collection $timeOff, Collection $busy): array
    {
        $service = $b->getRelation('service'); // chargé d'avance (with), jamais paresseusement
        $doers = $service instanceof Service ? $service->stylists->pluck('id')->all() : [];
        $overlaps = fn ($x) => $x->starts_at->lt($b->ends_at) && $x->ends_at->gt($b->starts_at);

        return [
            'reference' => $b->reference, 'starts_at' => $b->starts_at->format('Y-m-d\TH:i:s'), 'service_name' => $b->service_name,
            'customer_name' => $b->customer->fullName(), 'status' => $b->status->value,
            // Celles qui peuvent le reprendre : visibles, font la prestation, ni absentes ni occupées à cette heure
            'free_stylists' => $stylists->filter(fn (Stylist $s) => $s->id !== $b->stylist_id && $s->is_active && in_array($s->id, $doers, true)
                && ! $timeOff->where('stylist_id', $s->id)->contains($overlaps)
                && ! $busy->where('stylist_id', $s->id)->contains($overlaps))
                ->map(fn (Stylist $s) => ['id' => $s->id, 'name' => $s->display_name])->values(),
        ];
    }
}
