<?php

namespace App\Models;

use App\Http\Controllers\Api\V1\Admin\TeamAdminController;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;
use Spatie\Permission\Traits\HasRoles;

/**
 * Compte qui peut SE CONNECTER (client inscrit ou personnel).
 * HasRoles (spatie) : $user->hasPermissionTo('orders.update') — on vérifie des PERMISSIONS (ADR-004).
 *
 * Types pour l'analyse statique (Larastan) : colonnes converties et dates.
 *
 * @property string|null $last_name
 * @property string|null $email
 * @property Carbon|null $email_verified_at
 * @property Carbon|null $last_login_at
 * @property bool $must_change_password
 * @property string $password
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable, SoftDeletes;

    use LogsActivity;

    /** Liste blanche des champs remplissables en masse (protection « mass assignment ») */
    protected $fillable = ['first_name', 'last_name', 'email', 'phone', 'password', 'is_active'];

    /** Valeurs par défaut (le mode strict refuse un attribut absent d'un modèle tout juste créé) */
    protected $attributes = ['must_change_password' => false];

    /** Jamais renvoyés en JSON */
    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed', // toute affectation est automatiquement hachée (bcrypt)
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
        ];
    }

    /**
     * Fiche client métier associée (commandes, réservations)
     *
     * @return HasOne<Customer, $this>
     */
    public function customer(): HasOne
    {
        return $this->hasOne(Customer::class);
    }

    /** Journal d'audit (RG-SEC-01) : qui a modifié quoi, avec les valeurs avant et après */
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->useLogName('users')->logOnly(['first_name', 'last_name', 'email', 'phone', 'is_active'])->logOnlyDirty()->dontSubmitEmptyLogs();
    }

    /**
     * Comptes du personnel (rôles de l'ERP). Sans erreur si un rôle manque encore dans la base, contrairement à
     * ->role([...]) de Spatie qui lève « There is no role named … » (bug du 29 décembre 2026).
     *
     * @param  Builder<User>  $query
     */
    public function scopeStaff(Builder $query): void
    {
        $query->whereHas('roles', fn (Builder $q) => $q->whereIn('name', TeamAdminController::STAFF_ROLES));
    }
}
