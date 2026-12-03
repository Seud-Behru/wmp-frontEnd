import { useWmpStore } from '@/lib/store/wmpStore';
import type { Task, User } from '@/lib/types/wmp';
import { canUserAccessProject, canUserAccessTask } from '@/lib/utils/permissions';

const wait = (ms = 140) => new Promise((resolve) => setTimeout(resolve, ms));

export const mockApi = {
  async getVisibleProjects(user: User) {
    await wait(120);
    const { projects } = useWmpStore.getState();
    return projects.filter((p) => canUserAccessProject(user, p));
  },

  async getVisibleTasks(user: User): Promise<Task[]> {
    await wait(140);
    const { tasks, projects } = useWmpStore.getState();
    return tasks.filter((t) => {
      if (t.archived) return false;
      const proj = projects.find((p) => p.id === t.projectId);
      return canUserAccessTask(user, t, proj);
    });
  },

  async searchGlobal(query: string, user: User) {
    await wait(150);
    const q = query.trim().toLowerCase();
    const state = useWmpStore.getState();
    const visibleProjects = state.projects.filter((p) => canUserAccessProject(user, p));
    const visibleTasks = state.tasks.filter((t) =>
      canUserAccessTask(user, t, visibleProjects.find((p) => p.id === t.projectId))
    );
    const visibleDocs = state.wikiDocs.filter((d) =>
      !d.projectId || visibleProjects.some((p) => p.id === d.projectId)
    );
    const visiblePeople = user.role === 'GUEST' ? [] : state.users;

    if (!q) {
      return {
        tasks: visibleTasks.slice(0, 6),
        projects: visibleProjects.slice(0, 4),
        people: visiblePeople.slice(0, 4),
        docs: visibleDocs.slice(0, 3),
      };
    }

    return {
      tasks: visibleTasks.filter(
        (t) =>
          t.key.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.labels.some((l) => l.toLowerCase().includes(q))
      ),
      projects: visibleProjects.filter(
        (p) => p.key.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
      ),
      people: visiblePeople.filter(
        (u) => u.fullName.toLowerCase().includes(q) || u.jobTitle.toLowerCase().includes(q)
      ),
      docs: visibleDocs.filter(
        (d) => d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q)
      ),
    };
  },
};
