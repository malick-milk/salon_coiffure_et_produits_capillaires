<?php

namespace App\Notifications;

use App\Models\Booking;
use App\Notifications\Channels\SmsMessage;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * Le rendez-vous est CONFIÉ à une autre coiffeuse (« Confier à … », page Coiffeuses, décision du 21 décembre 2026) :
 * la cliente avait peut-être choisi sa coiffeuse, elle est prévenue avant de venir. Message lié à SON rendez-vous
 * (pas une offre) : envoyé à toutes, sans demander l'accord marketing. Le motif de l'absence n'est JAMAIS donné.
 */
class BookingReassigned extends BookingNotification
{
    public string $stylist;

    public function __construct(Booking $booking)
    {
        parent::__construct($booking);
        $this->stylist = (string) $booking->loadMissing('stylist')->stylist->display_name;
    }

    public function toSms(object $notifiable): SmsMessage
    {
        return new SmsMessage("Dabo Hair : votre RDV du {$this->whenText()} est maintenu, avec {$this->stylist}. Une question ? Répondez à ce message.");
    }

    public function toMail(object $notifiable): MailMessage
    {
        return $this->mail($notifiable, "Votre rendez-vous sera assuré par {$this->stylist} · {$this->reference}")
            ->line("Votre rendez-vous pour **{$this->service}** du **{$this->whenText()}** est **maintenu**, à la même heure.")
            ->line("Votre coiffeuse n’étant pas disponible ce jour-là, il sera assuré par **{$this->stylist}**.")
            ->line('Si vous préférez changer de date, choisissez un autre créneau : nous annulerons celui-ci à votre demande.')
            ->action('Voir mes rendez-vous', self::link('compte/reservations'))
            ->line("Référence : {$this->reference}");
    }

    protected function inboxTitle(): string
    {
        return "Votre rendez-vous sera assuré par {$this->stylist}";
    }

    protected function inboxPath(): ?string
    {
        return '/compte/reservations';
    }
}
