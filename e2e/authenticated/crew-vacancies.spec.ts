import { newProject } from "../projects";
import { dbQuery, expect, formData, test, type Session, type Tenant } from "../tenants";

/**
 * A crew vacancy counts the places it has filled. Places are filled by applying to a first-come-first-served
 * vacancy or by having an application accepted.
 */

const DATES = { start: "2036-08-01 09:00:00", end: "2036-08-02 18:00:00" };

async function newVacancy(session: Session, t: Tenant, firstComeFirstServed: boolean) {
  const project = await newProject(session, t, t.users.full.id, DATES);
  const name = `Vacancy ${project}`;
  dbQuery(
    `INSERT INTO projectsVacantRoles (projects_id, projectsVacantRoles_name, projectsVacantRoles_description, projectsVacantRoles_deleted,
       projectsVacantRoles_open, projectsVacantRoles_showPublic, projectsVacantRoles_added, projectsVacantRoles_slots, projectsVacantRoles_slotsFilled,
       projectsVacantRoles_firstComeFirstServed, projectsVacantRoles_fileUploads, projectsVacantRoles_collectPhone, projectsVacantRoles_privateToPM)
     VALUES (?, ?, 'Made by e2e', 0, 1, 0, '2024-01-01 00:00:00', 5, 0, ?, 0, 0, 0)`,
    [project, name, firstComeFirstServed ? 1 : 0],
  );
  const [{ id }] = dbQuery<{ id: number }>("SELECT projectsVacantRoles_id id FROM projectsVacantRoles WHERE projects_id = ?", [project]);
  return { project, id, name };
}

function slotsFilled(vacancyId: number) {
  return dbQuery<{ filled: number }>("SELECT projectsVacantRoles_slotsFilled filled FROM projectsVacantRoles WHERE projectsVacantRoles_id = ?", [vacancyId])[0].filled;
}

function crewOn(projectId: number) {
  return dbQuery<{ id: number; user: number; role: string }>(
    "SELECT crewAssignments_id id, users_userid user, crewAssignments_role role FROM crewAssignments WHERE projects_id = ? AND crewAssignments_deleted = 0",
    [projectId],
  );
}

function application(vacancyId: number) {
  return dbQuery<{ id: number; status: number }>(
    "SELECT projectsVacantRolesApplications_id id, projectsVacantRolesApplications_status status FROM projectsVacantRolesApplications WHERE projectsVacantRoles_id = ?",
    [vacancyId],
  )[0];
}

const apply = (session: Session, t: Tenant, vacancyId: number) =>
  session.api("/api/projects/crew/crewRoles/apply.php", { instances_id: t.instanceId, formData: formData({ projectsVacantRoles_id: vacancyId }) });

test("accepting an application fills a place", async ({ asA, tenants: { a } }) => {
  const vacancy = await newVacancy(asA, a, false);
  expect((await apply(asA, a, vacancy.id)).json).toMatchObject({ result: true });
  expect(slotsFilled(vacancy.id)).toBe(0);
  expect(crewOn(vacancy.project)).toEqual([]);

  const accepted = await asA.api("/api/projects/crew/crewRoles/accept.php", { instances_id: a.instanceId, projectsVacantRolesApplications_id: application(vacancy.id).id });
  expect(accepted.json).toMatchObject({ result: true });
  expect(application(vacancy.id).status).toBe(1);
  expect(slotsFilled(vacancy.id)).toBe(1);
  const [crew] = crewOn(vacancy.project);
  expect(crew).toMatchObject({ user: a.users.full.id, role: vacancy.name });
});
