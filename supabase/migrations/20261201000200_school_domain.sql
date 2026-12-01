-- School logo: the school's official domain; the UI shows its icon.
alter table public.sims add column if not exists school_domain text
  check (school_domain is null or school_domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$');

grant insert (school_domain) on public.sims to authenticated;
grant update (school_domain) on public.sims to authenticated;

update public.sims s set school_domain = d.domain
from (values
  ('https://stanfordsimulator.com', 'stanford.edu'),
  ('https://berkeley-simulator.pages.dev', 'berkeley.edu'),
  ('https://yale-walk-flow.base44.app', 'yale.edu'),
  ('https://www.findtheowl.dev', 'columbia.edu'),
  ('https://columbia-cu.vercel.app', 'columbia.edu'),
  ('https://vanderbiltsimulator.com', 'vanderbilt.edu'),
  ('https://utdsimulator.vercel.app', 'utdallas.edu'),
  ('https://harvard.yashvir.me', 'harvard.edu'),
  ('https://bama-simulator-nu.vercel.app', 'ua.edu'),
  ('https://soham360.github.io/uw-simulator', 'washington.edu'),
  ('https://imperial-simulator.pages.dev', 'imperial.ac.uk'),
  ('https://mcanning818.github.io/tulane-sim', 'tulane.edu'),
  ('https://longhornsimulator.com', 'utexas.edu'),
  ('https://nyu-simulator.vercel.app', 'nyu.edu'),
  ('https://uscsimulator.com', 'sc.edu'),
  ('https://usc-simulator.vercel.app', 'usc.edu'),
  ('https://umichsimulator.com', 'umich.edu'),
  ('https://purduesimulator.com', 'purdue.edu'),
  ('https://ucsd-simulator.vercel.app', 'ucsd.edu'),
  ('https://northeastern-simulator.vercel.app', 'northeastern.edu'),
  ('https://cmu-simulator.vercel.app', 'cmu.edu'),
  ('https://jhu-simulator.vercel.app', 'jhu.edu'),
  ('https://northwesternsimulator.com', 'northwestern.edu'),
  ('https://uchicagosimulator.com', 'uchicago.edu'),
  ('https://unc-simulator.vercel.app', 'unc.edu')
) as d(url, domain)
where s.url = d.url and s.school_domain is null;
