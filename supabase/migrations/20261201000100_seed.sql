-- Seed: every URL verified live (HTTP 200) on 2026-12-01.
-- Dropped: UBC and McGill (no live deploy), UCLA (2D pixel art, not 3D).
insert into public.sims (school, url, creator_handle, title, og_image) values
  ('Stanford',                      'https://stanfordsimulator.com',              null,             'Stanford Simulator', null),
  ('UC Berkeley',                   'https://berkeley-simulator.pages.dev',       'rikh1l',         'Berkeley Simulator', null),
  ('Yale',                          'https://yale-walk-flow.base44.app',          'alanwu379',      null, null),
  ('Columbia',                      'https://www.findtheowl.dev',                 'haileyhmt',      'Columbia University · Morningside Campus walking tour', 'https://www.findtheowl.dev/og.jpg?v=3'),
  ('Columbia',                      'https://columbia-cu.vercel.app',             null,             'Columbia', 'https://columbia-cu.vercel.app/card.jpg'),
  ('Vanderbilt',                    'https://vanderbiltsimulator.com',            'sefika_ozturk_', 'Vanderbilt Simulator', null),
  ('UT Dallas',                     'https://utdsimulator.vercel.app',            'abd4laTX',       'UT Dallas Simulator', null),
  ('Harvard',                       'https://harvard.yashvir.me',                 null,             'Harvard Simulator', null),
  ('Alabama',                       'https://bama-simulator-nu.vercel.app',       null,             'Bama Simulator', null),
  ('University of Washington',      'https://soham360.github.io/uw-simulator',    null,             'UW Simulator', null),
  ('Imperial College London',       'https://imperial-simulator.pages.dev',       null,             'Imperial Simulator', 'https://imperial-simulator.pages.dev/og-image.jpg'),
  ('Tulane',                        'https://mcanning818.github.io/tulane-sim',   null,             'Tulane Sim', null),
  ('UT Austin',                     'https://longhornsimulator.com',              null,             'Longhorn Simulator | Explore UT Austin in 3D', 'https://longhornsimulator.com/brand/og.jpg'),
  ('NYU',                           'https://nyu-simulator.vercel.app',           null,             'NYU sim', null),
  ('University of South Carolina',  'https://uscsimulator.com',                   null,             'University of South Carolina Simulator', 'https://uscsimulator.com/og.jpg'),
  ('USC',                           'https://usc-simulator.vercel.app',           null,             'USC Campus 3D', null),
  ('Michigan',                      'https://umichsimulator.com',                 null,             'Michigan Simulator', null),
  ('Purdue',                        'https://purduesimulator.com',                null,             'Purdue Simulator', null),
  ('UC San Diego',                  'https://ucsd-simulator.vercel.app',          null,             'UCSD Simulator — 1:1 Scale Campus (GTA III Edition)', null),
  ('Northeastern',                  'https://northeastern-simulator.vercel.app',  null,             'Northeastern Simulator', null),
  ('Carnegie Mellon',               'https://cmu-simulator.vercel.app',           null,             'CMU Simulator', 'https://cmu-simulator.vercel.app/og.jpg'),
  ('Johns Hopkins',                 'https://jhu-simulator.vercel.app',           null,             'JHU Simulator', null),
  ('Northwestern',                  'https://northwesternsimulator.com',          null,             'Northwestern Simulator', null),
  ('UChicago',                      'https://uchicagosimulator.com',              null,             'UChicago Simulator · Quadwalk', null),
  ('UNC Chapel Hill',               'https://unc-simulator.vercel.app',           null,             'UNC Simulator', null)
on conflict (url) do nothing;
