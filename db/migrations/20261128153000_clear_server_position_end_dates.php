<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class ClearServerPositionEndDates extends AbstractMigration
{
    /**
     * Server positions' start and end dates weren't enforced until now, and an end date used to be required, so
     * existing ones were often guesses that have since passed while the position is still in use. Clear them once,
     * so upgrading doesn't take away anyone's server permissions; from now on a position only ends if an admin
     * sets an end date on purpose. Start dates still in the future are brought forward to now for the same reason.
     */
    public function up(): void
    {
        // userPositions_start is ON UPDATE CURRENT_TIMESTAMP, so it's set to itself to keep it
        $this->execute("UPDATE userPositions SET userPositions_end = NULL, userPositions_start = userPositions_start WHERE userPositions_end IS NOT NULL");
        $this->execute("UPDATE userPositions SET userPositions_start = NOW() WHERE userPositions_start > NOW()");
    }

    public function down(): void
    {
        // The dates that were cleared aren't kept, so there's nothing to put back
    }
}
