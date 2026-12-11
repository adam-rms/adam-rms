<?php

declare(strict_types=1);

use Phinx\Db\Adapter\MysqlAdapter;
use Phinx\Migration\AbstractMigration;

final class RemoveBillingAndPlanLimits extends AbstractMigration
{
    /**
     * Stripe billing and the paid plans went with the hosted service, so the columns that held a business's plan,
     * its billing contact and its plan's user, asset and project limits are dropped, along with the Stripe keys in
     * the config table (secrets nothing reads any more).
     *
     * Suspension (instances_suspended, instances_suspendedReason) and the storage limit stay: a business that is
     * suspended now is still suspended afterwards, until a server administrator enables it.
     *
     * Each step checks what is there first, so this also runs on a database that has drifted.
     */
    private const COLUMNS = [
        'instances_planStripeCustomerId',
        'instances_hadTrial',
        'instances_billingUser',
        'instances_planName',
        'instances_suspendedReasonType',
        'instances_userLimit',
        'instances_assetLimit',
        'instances_projectLimit',
    ];

    public function up(): void
    {
        $table = $this->table('instances');

        // MySQL won't drop a column a foreign key still uses
        if ($table->hasForeignKey('instances_billingUser')) {
            $table->dropForeignKey('instances_billingUser')->update();
        }

        foreach (self::COLUMNS as $column) {
            if ($table->hasColumn($column)) $table->removeColumn($column);
        }
        $table->update();

        $this->execute("DELETE FROM `config` WHERE `config_key` IN ('STRIPE_KEY', 'STRIPE_WEBHOOK_SECRET', 'NEW_INSTANCE_SUSPENDED_REASON_TYPE')");
    }

    /**
     * Puts the columns back as they were, empty: what they held, and the deleted config rows, can't be restored.
     */
    public function down(): void
    {
        $this->table('instances')
            ->addColumn('instances_planName', 'string', ['null' => true, 'limit' => 500, 'default' => null, 'after' => 'instances_deleted'])
            ->addColumn('instances_projectLimit', 'integer', ['null' => false, 'default' => '0', 'limit' => MysqlAdapter::INT_REGULAR, 'comment' => '0 is unlimited', 'after' => 'instances_storageLimit'])
            ->addColumn('instances_assetLimit', 'integer', ['null' => false, 'default' => '0', 'limit' => MysqlAdapter::INT_REGULAR, 'comment' => '0 is unlimited', 'after' => 'instances_projectLimit'])
            ->addColumn('instances_userLimit', 'integer', ['null' => false, 'default' => '0', 'limit' => MysqlAdapter::INT_REGULAR, 'comment' => '0 is unlimited', 'after' => 'instances_assetLimit'])
            ->addColumn('instances_billingUser', 'integer', ['null' => true, 'default' => null, 'limit' => MysqlAdapter::INT_REGULAR])
            ->addColumn('instances_planStripeCustomerId', 'string', ['null' => true, 'limit' => 200, 'default' => null])
            ->addColumn('instances_hadTrial', 'boolean', ['null' => false, 'limit' => MysqlAdapter::INT_TINY, 'default' => 0, 'comment' => 'Whether this instance has ever had a free trial. Used to limit trials to one per instance.', 'after' => 'instances_planStripeCustomerId'])
            ->addColumn('instances_suspendedReasonType', 'string', ['null' => true, 'limit' => 200, 'default' => null, 'comment' => 'noplan = Need to setup a subscription. billing = Issue with plan, need to go to billing portal. other = Other reason.'])
            ->addForeignKey('instances_billingUser', 'users', 'users_userid', ['constraint' => 'instancesBillingUser_users_users_userid_fk', 'update' => 'CASCADE', 'delete' => 'SET_NULL'])
            ->update();
    }
}
