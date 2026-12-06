import { enforceRateLimits } from '../_shared/rateLimit.ts';
import { createRegisteredPlaceSearchHandler } from '../_shared/registeredPlaceSearch.ts';

Deno.serve(createRegisteredPlaceSearchHandler({
  supabaseUrl: Deno.env.get('SUPABASE_URL') ?? '',
  supabaseKey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
  fetch,
  limit: (req) => enforceRateLimits(req, [
    { scope: 'registered-place-search', limit: 90, windowSeconds: 60 },
  ]),
}));
