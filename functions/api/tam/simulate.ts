interface Env { DB?: D1Database; }
const json = (s:number,b:unknown)=>new Response(JSON.stringify(b),{status:s,headers:{'Content-Type':'application/json'}});
export const onRequestPost: PagesFunction<Env> = async ({request,env}) => {
  let body:any; try { body=await request.json(); } catch { return json(400,{success:false}); }
  if (!body.selected_industry || !body.target_role || !body.target_region) return json(400,{success:false,error:'missing fields'});
  const id = crypto.randomUUID();
  if (env.DB) {
    await env.DB.prepare(`INSERT INTO tam_simulations (id, selected_industry, target_role, target_region, estimated_leads_count) VALUES (?,?,?,?,?)`)
      .bind(id, body.selected_industry, body.target_role, body.target_region, Number(body.estimated_leads_count)||0).run();
  }
  return json(201,{success:true,id});
};
