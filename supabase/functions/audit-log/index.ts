import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const authHeader = req.headers.get('Authorization')

  if (!supabaseUrl || !serviceRoleKey || !authHeader) {
    return json({ error: 'Missing function configuration or authorization' }, 401)
  }

  const client = createClient(supabaseUrl, serviceRoleKey)
  const token = authHeader.replace('Bearer ', '')
  const { data: userData, error: userError } = await client.auth.getUser(token)

  if (userError || !userData.user) {
    return json({ error: 'Unauthorized' }, 401)
  }

  const body = await req.json()
  const { error } = await client.from('audit_logs').insert({
    user_id: userData.user.id,
    action: body.action,
    entity_type: body.entity_type,
    entity_id: body.entity_id,
    metadata: body.metadata ?? {},
  })

  if (error) {
    return json({ error: error.message }, 400)
  }

  return json({ ok: true }, 200)
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}
