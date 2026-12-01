export type Sim = {
  id: string;
  school: string;
  url: string;
  creator_handle: string | null;
  title: string | null;
  og_image: string | null;
  school_domain: string | null;
  created_at: string;
  score: number;
};

export const SIM_COLUMNS = "id, school, url, creator_handle, title, og_image, school_domain, created_at, score";
