<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;

/**
 * Une ligne du REGISTRE de la carte de fidélité (docs/16_FIDELITE.md). Jamais modifiée ni effacée à la main :
 * le solde d'une cliente est la somme de ses delta.
 *
 * @property int $id
 * @property int $customer_id
 * @property int|null $booking_id
 * @property string $kind earned | redeemed | expired | adjust_add | adjust_remove
 * @property int $delta
 * @property string|null $reason
 * @property int|null $recorded_by
 * @property Carbon|null $created_at
 */
class LoyaltyStamp extends Model
{
    use LogsActivity;

    public const UPDATED_AT = null; // une ligne du registre ne se modifie pas

    protected $fillable = ['customer_id', 'booking_id', 'kind', 'delta', 'reason', 'recorded_by'];

    protected function casts(): array
    {
        return ['delta' => 'integer', 'created_at' => 'datetime'];
    }

    /** @return BelongsTo<Booking, $this> */
    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    /** @return BelongsTo<User, $this> */
    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    /** Journal d'audit (RG-SEC-01) : chaque tampon, retrait et correction, avec le motif ; ni nom ni téléphone */
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->useLogName('loyalty')->logOnly(['customer_id', 'booking_id', 'kind', 'delta', 'reason'])->dontSubmitEmptyLogs();
    }
}
