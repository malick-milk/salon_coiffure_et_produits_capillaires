<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\AvailabilityRequest;
use App\Http\Resources\BusinessHourResource;
use App\Http\Resources\DeliveryZoneResource;
use App\Http\Resources\ServiceResource;
use App\Http\Resources\StylistResource;
use App\Models\BusinessHour;
use App\Models\DeliveryZone;
use App\Models\Service;
use App\Models\Setting;
use App\Models\Stylist;
use App\Services\Booking\AvailabilityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** Informations publiques du salon : prestations, coiffeurs, horaires, disponibilités, zones de livraison */
class SalonController extends Controller
{
    public function services(): AnonymousResourceCollection
    {
        return ServiceResource::collection(Service::query()->active()->with(['category', 'resserrageService'])->orderBy('position')->get());
    }

    public function stylists(Request $request): AnonymousResourceCollection
    {
        $request->validate(['service_id' => ['nullable', 'integer']]);
        // Absente aujourd'hui (maladie, congé…) : pas proposée ; elle revient seule après la date de fin.
        // Une absence plus tard est gérée par les créneaux (AvailabilityService bloque ces jours-là).
        $stylists = Stylist::query()->active()->with('services:id')
            ->whereDoesntHave('timeOff', fn ($t) => $t->where('starts_at', '<=', now())->where('ends_at', '>', now())->whereRaw('TIMESTAMPDIFF(HOUR, starts_at, ends_at) >= 24'))
            ->when($request->integer('service_id'), fn ($q, $id) => $q->whereHas('services', fn ($s) => $s->whereKey($id)))
            ->orderBy('display_name')->get();

        return StylistResource::collection($stylists);
    }

    public function businessHours(): AnonymousResourceCollection
    {
        return BusinessHourResource::collection(BusinessHour::query()->orderBy('day_of_week')->get());
    }

    public function deliveryZones(): AnonymousResourceCollection
    {
        // meta.free_delivery_threshold : livraison offerte à partir de ce montant (null = pas d'offre)
        return DeliveryZoneResource::collection(DeliveryZone::query()->active()->orderBy('fee')->get())
            ->additional(['meta' => ['free_delivery_threshold' => Setting::freeDeliveryThreshold()]]);
    }

    public function availability(AvailabilityRequest $request, AvailabilityService $availability): JsonResponse
    {
        $service = Service::query()->active()->findOrFail($request->integer('service_id'));
        $candidates = $service->stylists()->active()->pluck('stylists.id')->all();
        $stylistIds = $request->filled('stylist_id') ? array_values(array_intersect($candidates, [$request->integer('stylist_id')])) : $candidates;

        $day = $availability->forDay($request->string('date')->toString(), $service, $stylistIds);
        // On ne divulgue pas QUELS coiffeurs sont libres : seulement disponible / indisponible
        $day['slots'] = array_map(fn ($s) => ['time' => $s['time'], 'available' => $s['available']], $day['slots']);

        return response()->json(['data' => $day]);
    }
}
