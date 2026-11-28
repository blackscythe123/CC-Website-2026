import ProjectsIsolated from "../../components/ProjectsIsolated";
import { getAllProjects } from "../../lib/sections";
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Projects', description: 'Projects built by SSN Coding Club verticals.' };
export default function Page() {
  const projects = getAllProjects();
  return projects.length ? (
    <ProjectsIsolated projects={projects} />
  ) : (
    <main className="community-extra section-empty-panel">
      <header className="extra-heading"><h2><em>//</em> PROJECTS</h2></header>
      <div className="extra-empty" role="status"><p className="extra-handwritten">Projects from our verticals will appear here soon.</p></div>
    </main>
  );
}
