<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

/**
 * Supprimer un fichier SANS jamais rater un échec en silence.
 *
 * Piège trouvé par la QA (21 décembre 2026) : nos disques sont configurés avec 'throw' => false
 * (config/filesystems.php). Un échec de Storage::delete() ne lève donc PAS d'exception, il renvoie false.
 * Un simple try/catch ne voit rien. Ici, les deux formes d'échec (exception ou false) sont signalées à
 * l'équipe (report -> ErrorReporter), et l'appelant décide de la suite. Pour une pièce d'identité,
 * c'est la seule façon de savoir qu'un fichier personnel est resté sur le disque (loi 2008-12).
 */
final class Files
{
    public static function deleteOrReport(string $disk, string $path): bool
    {
        try {
            $deleted = Storage::disk($disk)->delete($path);
        } catch (Throwable $e) {
            report($e);

            return false;
        }
        if (! $deleted) {
            report(new RuntimeException("Fichier non supprimé du disque « {$disk} » : {$path}"));
        }

        return $deleted;
    }
}
