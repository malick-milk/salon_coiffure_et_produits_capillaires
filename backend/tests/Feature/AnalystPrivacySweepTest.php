<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Product;
use App\Models\Service;
use App\Models\Stylist;
use App\Models\User;
use App\Services\Analytics\CsvExporter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Route as RouteFacade;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Tests\TestCase;

/**
 * QA (20 décembre 2026) : balayage de TOUTES les routes GET de l'ERP que l'analyste peut ouvrir.
 * Aucune ne doit contenir le nom complet, le téléphone, l'e-mail, l'adresse ou la note d'une cliente.
 * Une nouvelle route ajoutée plus tard est balayée automatiquement.
 */
class AnalystPrivacySweepTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_aucune_route_ouverte_a_lanalyste_ne_contient_lidentite_dune_cliente(): void
    {
        [$opened, $leaks] = $this->sweep('analyst');
        $this->assertContains('api/v1/admin/analytics', $opened);
        $this->assertContains('api/v1/admin/dashboard', $opened);
        $this->assertGreaterThanOrEqual(12, count($opened), implode(', ', $opened));
        $this->assertSame([], $leaks, "Routes ouvertes à l'analyste : ".implode(', ', $opened));
    }

    /** Témoin : le balayage détecte bien les noms quand le rôle a customers.identity (sinon le test ci-dessus ne prouverait rien) */
    public function test_temoin_le_balayage_voit_les_noms_pour_la_caisse(): void
    {
        [, $leaks] = $this->sweep('cashier');
        $this->assertNotSame([], $leaks);
    }

    /** @return array{0: list<string>, 1: list<string>} */
    private function sweep(string $role): array
    {
        Carbon::setTestNow('2026-12-20 10:00:00');
        $customer = Customer::create(['first_name' => 'Ndèye-Fatou', 'last_name' => 'Kandji', 'phone' => '771119988', 'email' => 'ndeye.kandji@example.test']);
        $service = Service::query()->firstOrFail();
        $booking = Booking::create([
            'reference' => 'RDV-QA-SWEEP', 'customer_id' => $customer->id, 'service_id' => $service->id, 'stylist_id' => Stylist::query()->value('id'), 'source' => 'online',
            'status' => BookingStatus::Confirmed, 'starts_at' => now()->setTime(15, 0), 'ends_at' => now()->setTime(16, 0),
            'service_name' => $service->name, 'duration_minutes' => 60, 'price' => 8000, 'customer_notes' => 'Note privée QA',
        ]);
        $order = Order::query()->latest('placed_at')->firstOrFail();

        $this->actingAs(tap(User::factory()->create())->assignRole($role));

        $params = [
            'reference' => [$order->reference, $booking->reference], 'product' => [Product::query()->value('id')],
            'dataset' => CsvExporter::DATASETS,
        ];
        $opened = [];
        $bodies = [];
        /** @var Route $route */
        foreach (RouteFacade::getRoutes() as $route) {
            if (! in_array('GET', $route->methods(), true) || ! str_starts_with($route->uri(), 'api/v1/admin')) {
                continue;
            }
            preg_match_all('/\{(\w+)\??\}/', $route->uri(), $m);
            $combos = [$route->uri()];
            foreach ($m[1] as $name) {
                $values = $params[$name] ?? [1];
                $combos = collect($combos)->flatMap(fn ($u) => collect($values)->map(fn ($v) => preg_replace('/\{'.$name.'\??\}/', (string) $v, $u)))->all();
            }
            foreach ($combos as $uri) {
                $response = $this->get('/'.$uri.(str_contains($uri, 'bookings') ? '?from=2026-12-01&to=2026-12-31' : ''), ['Accept' => 'application/json']);
                if ($response->getStatusCode() === 200) {
                    $opened[] = $uri;
                    $bodies[$uri] = $response->baseResponse instanceof StreamedResponse ? $response->streamedContent() : $response->getContent();
                }
            }
        }
        $pii = ['Ndèye-Fatou Kandji', 'Kandji', '771119988', 'ndeye.kandji@example.test', 'Note privée QA'];
        foreach (Customer::all() as $c) {
            $pii[] = $c->fullName();
            if ($c->phone) {
                $pii[] = $c->phone;
            }
            if ($c->email) {
                $pii[] = $c->email;
            }
        }
        foreach (Order::query()->whereNotNull('shipping_address')->pluck('shipping_address') as $line) {
            $pii[] = $line;
        }
        $leaks = [];
        foreach ($bodies as $uri => $body) {
            $decoded = json_decode($body) !== null ? json_encode(json_decode($body), JSON_UNESCAPED_UNICODE) : $body;
            foreach (array_unique($pii) as $needle) {
                if ($needle !== '' && str_contains($decoded, $needle)) {
                    $leaks[] = "{$uri} contient « {$needle} »";
                }
            }
        }

        return [$opened, $leaks];
    }
}
