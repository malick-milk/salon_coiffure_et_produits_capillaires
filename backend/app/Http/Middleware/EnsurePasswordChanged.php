<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Mot de passe provisoire (nouvel employé, 20 décembre 2026) : tant qu'il n'est pas changé, l'ERP refuse tout.
 * Le frontend affiche alors l'écran « Choisissez votre mot de passe ». Sécurité côté serveur, pas seulement à l'écran.
 */
class EnsurePasswordChanged
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->must_change_password) {
            return response()->json(['message' => 'Choisissez d’abord votre mot de passe personnel.', 'code' => 'password_change_required'], 403);
        }

        return $next($request);
    }
}
