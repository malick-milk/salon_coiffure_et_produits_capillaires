<?php

namespace App\Support;

use App\Models\Customer;
use App\Models\User;

/**
 * Qui peut voir l'IDENTITÉ des clientes (nom, téléphone, e-mail, adresse, notes) dans l'ERP :
 * la permission customers.identity, donnée à tout le personnel SAUF l'analyste de données (20 décembre 2026).
 * Loi 2008-12, minimisation : l'analyste travaille sur des chiffres et des identifiants, « Cliente n°42 ».
 */
final class CustomerIdentity
{
    public static function visible(?User $user): bool
    {
        return $user !== null && $user->can('customers.identity');
    }

    public static function name(Customer $customer, ?User $user): string
    {
        return self::visible($user) ? $customer->fullName() : self::anonymous($customer->id);
    }

    public static function anonymous(int $id): string
    {
        return "Cliente n°{$id}";
    }
}
