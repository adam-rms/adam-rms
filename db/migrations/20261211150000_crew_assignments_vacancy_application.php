<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class CrewAssignmentsVacancyApplication extends AbstractMigration
{
    /**
     * Records which vacancy application a crew assignment came from, so removing that crew member gives the vacancy its
     * place back even after the role or the vacancy is renamed, and never for someone added by hand to a role of the same name.
     *
     * Assignments made before this column existed are matched to their successful application by project, role name and user,
     * where exactly one assignment and one application match.
     */
    public function up(): void
    {
        $this->table('crewAssignments')
            ->addColumn('projectsVacantRolesApplications_id', 'integer', [
                'null' => true,
                'default' => null,
                'comment' => 'The vacancy application this assignment came from, if any',
            ])
            ->addForeignKey('projectsVacantRolesApplications_id', 'projectsVacantRolesApplications', 'projectsVacantRolesApplications_id', [
                'constraint' => 'crewAssignments_projectsVacantRolesApplications_fk',
                'update' => 'CASCADE',
                'delete' => 'SET_NULL',
            ])
            ->update();

        // Only where it is certain which assignment an application led to: a user added by hand to a role with the vacancy's name,
        // or two vacancies with one name, would otherwise share an application, and removing the wrong one would free the place
        $pairs = "SELECT crewAssignments.crewAssignments_id AS assignment, projectsVacantRolesApplications.projectsVacantRolesApplications_id AS application
                FROM crewAssignments
                JOIN projectsVacantRoles ON projectsVacantRoles.projects_id = crewAssignments.projects_id
                    AND projectsVacantRoles.projectsVacantRoles_name = crewAssignments.crewAssignments_role
                    AND projectsVacantRoles.projectsVacantRoles_deleted = 0
                JOIN projectsVacantRolesApplications ON projectsVacantRolesApplications.projectsVacantRoles_id = projectsVacantRoles.projectsVacantRoles_id
                    AND projectsVacantRolesApplications.users_userid = crewAssignments.users_userid
                    AND projectsVacantRolesApplications.projectsVacantRolesApplications_status = 1
                    AND projectsVacantRolesApplications.projectsVacantRolesApplications_deleted = 0
                    AND projectsVacantRolesApplications.projectsVacantRolesApplications_withdrawn = 0
                WHERE crewAssignments.crewAssignments_deleted = 0";
        $this->execute("
            UPDATE crewAssignments
            JOIN (SELECT MIN(assignment) AS assignment, application FROM ($pairs) AS byApplication GROUP BY application HAVING COUNT(*) = 1) AS linked
                ON linked.assignment = crewAssignments.crewAssignments_id
            JOIN (SELECT assignment FROM ($pairs) AS byAssignment GROUP BY assignment HAVING COUNT(*) = 1) AS unambiguous
                ON unambiguous.assignment = crewAssignments.crewAssignments_id
            SET crewAssignments.projectsVacantRolesApplications_id = linked.application
        ");
    }

    public function down(): void
    {
        $this->table('crewAssignments')
            ->dropForeignKey('projectsVacantRolesApplications_id')
            ->removeColumn('projectsVacantRolesApplications_id')
            ->update();
    }
}
