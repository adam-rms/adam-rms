import { newProject } from "../projects";
import { dbQuery, expect, formData, test, type Session, type Tenant } from "../tenants";

/**
 * A crew vacancy counts the places it has filled. Places are filled by applying to a first-come-first-served
 * vacancy or by having an application accepted, and are given back when that crew member is removed (issue #523).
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
const unassign = (session: Session, t: Tenant, crewAssignmentId: number) =>
  session.api("/api/projects/crew/unassign.php", { instances_id: t.instanceId, crewAssignments_id: crewAssignmentId });

test("removing a crew member who took a first-come-first-served place gives the place back", async ({ asA, tenants: { a } }) => {
  const vacancy = await newVacancy(asA, a, true);
  expect((await apply(asA, a, vacancy.id)).json).toMatchObject({ result: true });
  expect(slotsFilled(vacancy.id)).toBe(1);
  const [crew] = crewOn(vacancy.project);
  expect(crew).toMatchObject({ user: a.users.full.id, role: vacancy.name });

  expect((await unassign(asA, a, crew.id)).json).toMatchObject({ result: true });
  expect(crewOn(vacancy.project)).toEqual([]);
  expect(slotsFilled(vacancy.id)).toBe(0);
  // Their application no longer counts as successful, so it can't give the place back twice
  expect(application(vacancy.id).status).toBe(2);
});

test("accepting an application fills a place, and removing that crew member gives it back", async ({ asA, tenants: { a } }) => {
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

  expect((await unassign(asA, a, crew.id)).json).toMatchObject({ result: true });
  expect(slotsFilled(vacancy.id)).toBe(0);
});

test("removing crew who weren't recruited through a vacancy leaves its places alone", async ({ asA, tenants: { a } }) => {
  const vacancy = await newVacancy(asA, a, true);
  expect((await apply(asA, a, vacancy.id)).json).toMatchObject({ result: true });
  // Someone else, added by hand to a role with the vacancy's name
  dbQuery("INSERT INTO crewAssignments (projects_id, users_userid, crewAssignments_role, crewAssignments_deleted, crewAssignments_rank) VALUES (?, ?, ?, 0, 99)",
    [vacancy.project, a.users.limited.id, vacancy.name]);
  const byHand = crewOn(vacancy.project).find((crew) => crew.user === a.users.limited.id)!;

  expect((await unassign(asA, a, byHand.id)).json).toMatchObject({ result: true });
  expect(slotsFilled(vacancy.id)).toBe(1);
  expect(application(vacancy.id).status).toBe(1);
});

test("removing a recruited crew member gives the place back even after their role and the vacancy are renamed", async ({ asA, tenants: { a } }) => {
  const vacancy = await newVacancy(asA, a, true);
  expect((await apply(asA, a, vacancy.id)).json).toMatchObject({ result: true });
  const [crew] = crewOn(vacancy.project);
  expect((await asA.api("/api/projects/crew/edit.php", { instances_id: a.instanceId, crewAssignments_id: crew.id, crewAssignments_role: "Renamed role" })).json).toMatchObject({ result: true });
  dbQuery("UPDATE projectsVacantRoles SET projectsVacantRoles_name = 'Renamed vacancy' WHERE projectsVacantRoles_id = ?", [vacancy.id]);

  expect((await unassign(asA, a, crew.id)).json).toMatchObject({ result: true });
  expect(slotsFilled(vacancy.id)).toBe(0);
  expect(application(vacancy.id).status).toBe(2);
});

test("an application can only be decided once, so accepting it again doesn't fill a second place", async ({ asA, tenants: { a } }) => {
  const vacancy = await newVacancy(asA, a, false);
  expect((await apply(asA, a, vacancy.id)).json).toMatchObject({ result: true });
  const accept = () => asA.api("/api/projects/crew/crewRoles/accept.php", { instances_id: a.instanceId, projectsVacantRolesApplications_id: application(vacancy.id).id });
  expect((await accept()).json).toMatchObject({ result: true });
  expect((await accept()).json).toMatchObject({ result: false });
  expect(slotsFilled(vacancy.id)).toBe(1);
  expect(crewOn(vacancy.project)).toHaveLength(1);

  // Nor can it be rejected now, which would leave the crew member in place with no way to give the place back
  const rejected = await asA.api("/api/projects/crew/crewRoles/reject.php", { instances_id: a.instanceId, projectsVacantRolesApplications_id: application(vacancy.id).id, message: "e2e" });
  expect(rejected.json).toMatchObject({ result: false });
  expect(application(vacancy.id).status).toBe(1);
});
