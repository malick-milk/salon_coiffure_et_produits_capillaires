<?php

use App\Exceptions\InsufficientStockException;
use App\Exceptions\SlotUnavailableException;
use App\Http\Middleware\EnsurePasswordChanged;
use App\Http\Middleware\SecurityHeaders;
use App\Services\Monitoring\ErrorReporter;
use App\Support\SecurityLog;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Exceptions\UnauthorizedException;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Sanctum en mode SPA : les requêtes venant du frontend (SANCTUM_STATEFUL_DOMAINS)
        // sont authentifiées par cookie de session + protection CSRF (ADR-003)
        $middleware->statefulApi();

        // Visiteur non connecté sur une route protégée : jamais de redirection vers une page « login » (elle n'existe
        // pas dans l'API ; Laravel plantait en 500 quand la requête n'envoyait pas « Accept: application/json »,
        // par exemple un robot ou une adresse tapée dans le navigateur). Réponse 401 en JSON à la place.
        $middleware->redirectGuestsTo(fn (Request $request) => $request->is('api/*') ? null : '/connexion');

        // En-têtes de sécurité sur TOUTES les réponses (étape 10, OWASP A05)
        $middleware->append(SecurityHeaders::class);

        // Middlewares de spatie/laravel-permission : ->middleware('permission:orders.manage') sur une route
        $middleware->alias([
            'permission' => PermissionMiddleware::class,
            'role' => RoleMiddleware::class,
            'password.changed' => EnsurePasswordChanged::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Suivi des erreurs (21 novembre 2026) : chaque erreur RAPPORTÉE (pas les 404, 422, 401…) est enregistrée et
        // signalée par e-mail à la propriétaire. Laravel continue ensuite son traitement normal (journal).
        $exceptions->report(fn (Throwable $e) => app(ErrorReporter::class)->fromException($e));
        // Un créneau déjà pris ou un stock insuffisant sont des REFUS PRÉVUS (réponse 409 claire à la cliente),
        // pas des pannes : ni ligne dans error_reports, ni e-mail à la propriétaire (QA du 21 décembre 2026).
        $exceptions->dontReport([SlotUnavailableException::class, InsufficientStockException::class]);

        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Messages d'erreur de l'API en français, au format du contrat : { "message": "…" }.
        // En production, jamais de détail technique (trace, requête SQL) dans la réponse.
        // Exceptions MÉTIER -> 409 Conflit, au format attendu par le frontend
        $exceptions->render(fn (SlotUnavailableException $e) => response()->json(['message' => $e->getMessage()], 409));
        $exceptions->render(fn (InsufficientStockException $e) => response()->json(['message' => $e->getMessage(), 'items' => $e->items], 409));

        // Permission manquante (spatie) : 403 au même format que les autres erreurs
        $exceptions->render(function (UnauthorizedException $e, Request $request) {
            if ($request->is('api/*')) {
                // Un membre du personnel qui tente une action hors de ses droits : à surveiller (OWASP A09)
                SecurityLog::event('access.denied', $request, ['reason' => 'permission']);

                return response()->json(['message' => 'Vous n’avez pas la permission d’effectuer cette action.'], 403);
            }
        });
        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['message' => 'Non authentifié.'], 401);
            }
        });
        $exceptions->render(function (NotFoundHttpException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['message' => 'Ressource introuvable.'], 404);
            }
        });
        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            // 403 d'une Policy (la commande d'un autre client : tentative d'IDOR) et 429 (abus) : tracés
            if (in_array($e->getStatusCode(), [403, 429], true)) {
                SecurityLog::event($e->getStatusCode() === 403 ? 'access.denied' : 'rate.limited', $request, ['reason' => $e->getStatusCode() === 403 ? 'policy' : 'throttle']);
            }

            return match ($e->getStatusCode()) {
                403 => response()->json(['message' => 'Accès refusé.'], 403),
                419 => response()->json(['message' => 'Session expirée. Rechargez la page.'], 419),
                429 => response()->json(['message' => 'Trop de requêtes. Réessayez dans un instant.'], 429, $e->getHeaders()),
                default => null, // les autres erreurs HTTP gardent leur message (abort(422, '…'))
            };
        });

        // DERNIER FILET (comme un « catch (Exception e) » tout en haut d'un programme Java) : une erreur que personne
        // n'a prévue (base coupée, bug, disque plein). Elle est déjà SIGNALÉE plus haut (report -> ErrorReporter) ;
        // ici on décide seulement de ce que voit l'utilisateur : un message clair en français, jamais la trace,
        // la requête SQL ni le chemin d'un fichier (OWASP A05). En développement (APP_DEBUG=true), le détail reste
        // affiché pour pouvoir corriger.
        $exceptions->render(function (Throwable $e, Request $request) {
            if (! $request->is('api/*') || config('app.debug')
                || $e instanceof HttpExceptionInterface || $e instanceof ValidationException
                || $e instanceof AuthenticationException || $e instanceof HttpResponseException) {
                return null; // Laravel garde son traitement habituel (422, 401, réponses déjà prêtes)
            }

            return response()->json(['message' => 'Une erreur inattendue est survenue. L’équipe est prévenue ; réessayez dans un instant.'], 500);
        });
    })->create();
