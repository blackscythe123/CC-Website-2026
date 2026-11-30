import PlannedSectionPreview from '@coding-club/scrapbook-ui/PlannedSectionPreview';
import ProjectsIsolated from "../../components/ProjectsIsolated";
import { getAllProjects } from "../../lib/sections";
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Projects', description: 'Projects built by SSN Coding Club verticals.' };
export default function Page() {
  const projects = getAllProjects();
  return projects.length ? (
    <ProjectsIsolated projects={projects} />
  ) : <PlannedSectionPreview type="projects" label="SSN Coding Club"/>;
}
