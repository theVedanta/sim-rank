-- Alabama sim creator confirmed by the maker.
update public.sims set creator_handle = 'thvdnta'
where url = 'https://bama-simulator-nu.vercel.app' and creator_handle is null;
