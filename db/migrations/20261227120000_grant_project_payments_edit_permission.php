<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class GrantProjectPaymentsEditPermission extends AbstractMigration
{
    /**
     * Gives the new PROJECTS:PROJECT_PAYMENTS:EDIT permission to every role that can already both create and
     * delete payments, as those roles could change one anyway by deleting it and adding it again.
     */
    public function up(): void
    {
        $this->execute("UPDATE instancePositions SET instancePositions_actions = CONCAT(instancePositions_actions, ',PROJECTS:PROJECT_PAYMENTS:EDIT') WHERE FIND_IN_SET('PROJECTS:PROJECT_PAYMENTS:CREATE', REPLACE(instancePositions_actions, ' ', '')) AND FIND_IN_SET('PROJECTS:PROJECT_PAYMENTS:DELETE', REPLACE(instancePositions_actions, ' ', '')) AND NOT FIND_IN_SET('PROJECTS:PROJECT_PAYMENTS:EDIT', REPLACE(instancePositions_actions, ' ', ''))");
    }

    public function down(): void
    {
        $this->execute("UPDATE instancePositions SET instancePositions_actions = TRIM(BOTH ',' FROM REPLACE(CONCAT(',', REPLACE(instancePositions_actions, ' ', ''), ','), ',PROJECTS:PROJECT_PAYMENTS:EDIT,', ',')) WHERE FIND_IN_SET('PROJECTS:PROJECT_PAYMENTS:EDIT', REPLACE(instancePositions_actions, ' ', ''))");
    }
}
