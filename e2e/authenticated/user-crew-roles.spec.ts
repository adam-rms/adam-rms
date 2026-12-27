import { dbQuery, expect, test } from "../tenants";

// Issue #631: a sub-project is often just called "Get In" or "Show", which says little without its parent's name
test("a user's crew roles name a sub-project's parent project", async ({ asA, tenants: { a } }) => {
  const stamp = Date.now();
  const newProject = async (name: string, parent?: number) => {
    const created = await asA.api("/api/projects/new.php", {
      instances_id: a.instanceId, projects_name: name, projects_manager: a.users.full.id, projectsType_id: a.projectTypeId,
      ...(parent ? { projects_parent_project_id: parent } : {}),
    });
    expect(created.json, `creating ${name}`).toMatchObject({ result: true });
    return created.json.response.projects_id as number;
  };
  const parent = await newProject(`Tour ${stamp}`);
  const sub = await newProject(`Get In ${stamp}`, parent);
  for (const [project, role] of [[parent, "Tour manager"], [sub, "Rigger"]] as const) {
    dbQuery("INSERT INTO crewAssignments (projects_id, users_userid, crewAssignments_role, crewAssignments_deleted, crewAssignments_rank) VALUES (?, ?, ?, 0, 1)",
      [project, a.users.limited.id, role]);
  }

  const profile = await asA.page(`/user.php?id=${a.users.limited.id}`);
  expect(profile.status).toBe(200);
  const links = (project: number) => [...profile.body.matchAll(new RegExp(`/project/\\?id=${project}">([^<]*)</a>`, "g"))].map((match) => match[1].trim());
  expect(links(sub)).toEqual([`Tour ${stamp} - Get In ${stamp}`]);
  expect(links(parent)).toEqual([`Tour ${stamp}`]);
});
