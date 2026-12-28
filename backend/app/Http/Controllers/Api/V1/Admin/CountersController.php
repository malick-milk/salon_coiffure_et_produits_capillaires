<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Pastilles du menu de l'ERP (maquette validée le 28 décembre 2026) : le travail en attente,
 * visible depuis TOUTES les pages, pas seulement le tableau de bord.
 *
 * - Uniquement des NOMBRES : aucun nom, aucun téléphone (loi 2008-12, rôle analyste compris).
 * - Chaque compteur suit la permission de SA rubrique : une coiffeuse (bookings.view) ne reçoit pas
 *   le nombre de commandes ; une caissière (orders.view) ne reçoit pas celui des rendez-vous.
 *   Une clé absente veut dire « pas pour vous », pas « zéro ».
 * - Appelé chaque minute par chaque écran ouvert : deux COUNT(*) sur des colonnes indexées, rien d'autre.
 */
class CountersController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = [];
        if ($user->can('orders.view')) {
            $data['orders_to_process'] = Order::query()->toProcess()->count();
        }
        if ($user->can('bookings.view')) {
            $data['bookings_to_confirm'] = Booking::query()->toConfirm()->count();
        }

        return response()->json(['data' => $data]);
    }
}
