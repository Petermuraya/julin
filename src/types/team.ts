export type TeamMember = {
  id: string;
  name: string;
  role: string;
  bio: string;
  image: string;
  visible: boolean;
};

export const defaultTeamMembers: TeamMember[] = [
  { id: "francis-managing-director", name: "Francis", role: "Managing Director", bio: "", image: "/francis-md.jpg", visible: true },
  { id: "property-sales", name: "Property Sales Team", role: "Property Sales and Marketing", bio: "Supporting clear property information and buyer enquiries.", image: "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=600&h=700&q=85", visible: true },
  { id: "property-advisory", name: "Property Advisory Team", role: "Property Advisory", bio: "Helping clients explore property options and next steps.", image: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=600&h=700&q=85", visible: true },
  { id: "client-support", name: "Client Support Team", role: "Client Support", bio: "Coordinating enquiries and viewing requests.", image: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&h=700&q=85", visible: true },
  { id: "tenant-relations", name: "Tenant Relations Team", role: "Tenant Relations", bio: "Supporting tenant and rental enquiries.", image: "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=600&h=700&q=85", visible: true },
];
