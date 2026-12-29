<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Admin\ChangeOrderStatusAction;
use App\Actions\Admin\RecordPaymentAction;
use App\Enums\OrderStatus;
use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Http\Resources\OrderDetailResource;
use App\Models\Invoice;
use App\Models\Order;
use App\Support\CustomerIdentity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class OrderAdminController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'status' => ['nullable', Rule::enum(OrderStatus::class)],
            'payment_status' => ['nullable', 'in:unpaid,paid,refunded'],
            'search' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
            // Vue « À traiter » (pastille du menu, maquette validée le 29 décembre 2026) : mêmes commandes que le compteur
            'to_process' => ['nullable', 'boolean'],
        ]);
        $toProcess = (bool) ($f['to_process'] ?? false);
        $identity = CustomerIdentity::visible($request->user());
        $page = Order::query()->with('customer')->withSum('items as items_count', 'quantity')
            ->when($toProcess, fn ($q) => $q->toProcess())
            ->when($f['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->when($f['payment_status'] ?? null, fn ($q, $s) => $q->where('payment_status', $s))
            ->when($f['search'] ?? null, function ($q, $s) use ($identity) {
                $term = '%'.addcslashes($s, '%_\\').'%';
                // Sans accès à l'identité (analyste) : recherche par référence seulement, pas par nom ni téléphone
                $q->where(fn ($w) => $w->where('reference', 'like', $term)->when($identity, fn ($w) => $w->orWhereHas('customer', fn ($c) => $c->where('first_name', 'like', $term)->orWhere('last_name', 'like', $term)->orWhere('phone', 'like', $term))));
            })
            // À traiter : la plus ANCIENNE d'abord (celle qui attend depuis le plus longtemps) ; sinon la plus récente
            // Second critère (id) : deux commandes reçues à la même seconde gardent un ordre FIXE d'une page à l'autre,
            // sinon MySQL peut en montrer une sur deux pages et en oublier une autre (revue QA du 29 décembre 2026)
            ->when($toProcess, fn ($q) => $q->oldest('placed_at')->oldest('id'), fn ($q) => $q->latest('placed_at')->latest('id'))->paginate(20);

        return response()->json([
            'data' => $page->getCollection()->map(fn (Order $o) => [
                'reference' => $o->reference, 'customer_name' => $identity ? $o->customer->fullName() : CustomerIdentity::anonymous($o->customer_id), 'customer_phone' => $identity ? $o->customer->phone : null,
                'customer_type' => $o->customer->customer_type->value, 'channel' => $o->channel->value, 'fulfillment_method' => $o->fulfillment_method->value,
                'status' => $o->status->value, 'payment_status' => $o->payment_status->value, 'items_count' => (int) $o->items_count,
                'total' => $o->total, 'placed_at' => $o->placed_at->format('Y-m-d\TH:i:s'),
            ]),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    public function show(Request $request, string $reference): JsonResponse
    {
        $detail = $this->detail(Order::query()->where('reference', $reference)->firstOrFail());

        return response()->json(['data' => CustomerIdentity::visible($request->user()) ? $detail : self::anonymize($detail)]);
    }

    public function updateStatus(Request $request, string $reference, ChangeOrderStatusAction $change): JsonResponse
    {
        $data = $request->validate(['status' => ['required', Rule::enum(OrderStatus::class)], 'reason' => ['nullable', 'string', 'max:255']]);
        $order = Order::query()->where('reference', $reference)->firstOrFail();
        $change->execute($order, OrderStatus::from($data['status']), $request->user(), $data['reason'] ?? null);

        return response()->json(['data' => $this->detail($order->fresh())]);
    }

    public function recordPayment(Request $request, string $reference, RecordPaymentAction $record): JsonResponse
    {
        $data = $request->validate(['method' => ['required', Rule::enum(PaymentMethod::class)], 'provider_reference' => ['nullable', 'string', 'max:191']]);
        $order = Order::query()->where('reference', $reference)->firstOrFail();
        $record->execute($order, PaymentMethod::from($data['method']), $request->user(), $data['provider_reference'] ?? null);

        return response()->json(['data' => $this->detail($order->fresh())]);
    }

    /**
     * Détail lu par l'analyste : ni nom, ni téléphone, ni e-mail, ni adresse, ni note de la cliente
     *
     * @param  array<string, mixed>  $detail
     * @return array<string, mixed>
     */
    private static function anonymize(array $detail): array
    {
        $detail['customer'] = ['name' => CustomerIdentity::anonymous((int) ($detail['customer_id'] ?? 0)), 'phone' => null, 'email' => null, 'type' => $detail['customer']['type']];
        $detail['shipping_address'] = $detail['shipping_address'] ? ['city' => $detail['shipping_address']['city'], 'district' => null, 'address_line' => null, 'landmark' => null] : null;
        $detail['customer_notes'] = null;
        $detail['pickup_code'] = null;
        unset($detail['customer_id']);

        return $detail;
    }

    /** Détail ERP : le détail client + qui est le client, paiements, facture, transitions possibles */
    private function detail(Order $order): array
    {
        $order->load(['items.product', 'deliveryZone', 'customer', 'payments', 'pickupPoint']);
        $invoice = Invoice::query()->where('order_id', $order->id)->where('type', 'invoice')->first();

        return [
            ...(new OrderDetailResource($order))->resolve(),
            'customer_id' => $order->customer_id,
            'customer' => ['name' => $order->customer->fullName(), 'phone' => $order->customer->phone, 'email' => $order->customer->email, 'type' => $order->customer->customer_type->value],
            'channel' => $order->channel->value,
            'customer_notes' => $order->customer_notes,
            'cancellation_reason' => $order->cancellation_reason,
            'picked_up_at' => $order->picked_up_at?->format('Y-m-d\TH:i:s'), // étape 14 : remise confirmée par le partenaire
            'payments' => $order->payments->map(fn ($p) => ['method' => $p->method->value, 'amount' => $p->amount, 'paid_at' => $p->paid_at?->format('Y-m-d\TH:i:s'), 'provider_reference' => $p->provider_reference]),
            'invoice_number' => $invoice?->number,
            'allowed_transitions' => array_map(fn (OrderStatus $s) => $s->value, $order->status->transitions($order->fulfillment_method)),
        ];
    }
}
