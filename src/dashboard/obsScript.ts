// OBS scene plan + the Lua script built from it (DisplayHud "OBS scenes").
//
// The plan says which overlay goes into which OBS scene with which theme. It
// is saved per tournament (PUT /api/tournaments/:id/obs-scenes). The script
// runs in OBS (Tools > Scripts, built-in Lua, nothing to install) and, when
// its "Apply" button is pressed:
//   - creates every scene of the plan that OBS doesn't have yet;
//   - for every overlay, reuses a ScoreSync browser source that already shows
//     the same overlay (same view / panel / layout, any theme or round) and
//     points it at the new link, or creates a new one;
//   - adds that source to its scene if it isn't in it yet.
// One source per link, shared by every scene that uses it: OBS then runs one
// browser for it instead of one per scene, so one data connection.

export interface ObsSceneItem { groupId: string; viewKey: string; theme: string; label: string }
export interface ObsScene { name: string; items: ObsSceneItem[] }

export interface ObsScriptSource { name: string; url: string; key: string }
export interface ObsScriptScene { name: string; sources: ObsScriptSource[] }

/** What makes two ScoreSync links "the same overlay": the view, the panel
 * and a Designer layout id, never the theme, round or host. Must match
 * `overlay_key` in the Lua below. */
export function overlayKeyOf(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { return ''; }
  const layout = u.pathname.match(/\/o\/([^/?#]+)/);
  if (!u.pathname.includes('/public/') && !layout) return '';
  const view = u.searchParams.get('view') || '';
  const panel = u.searchParams.get('panel') || '';
  return `${view}|${panel}|${layout ? layout[1] : ''}`;
}

/** The sources of every scene, with one name per distinct link. Items whose
 * link can't be built (no match picked yet) are left out and listed. */
export function buildScriptPlan(
  scenes: ObsScene[],
  linkOf: (item: ObsSceneItem) => string | null,
): { scenes: ObsScriptScene[]; missing: string[] } {
  const nameByUrl = new Map<string, string>();
  const usedNames = new Set<string>();
  const missing: string[] = [];
  const out: ObsScriptScene[] = scenes.map((scene) => {
    const sources: ObsScriptSource[] = [];
    for (const item of scene.items) {
      const url = linkOf(item);
      if (!url) { missing.push(`${scene.name}: ${item.label || item.viewKey}`); continue; }
      let name = nameByUrl.get(url);
      if (!name) {
        const base = `SS ${item.label || item.viewKey}${item.theme && item.groupId !== 'observer' ? ` (${item.theme})` : ''}`;
        name = base;
        for (let n = 2; usedNames.has(name); n++) name = `${base} ${n}`;
        usedNames.add(name);
        nameByUrl.set(url, name);
      }
      if (!sources.some((s) => s.name === name)) sources.push({ name, url, key: overlayKeyOf(url) });
    }
    return { name: scene.name, sources };
  });
  return { scenes: out, missing };
}

const luaStr = (s: string) =>
  '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n') + '"';

export function buildObsLuaScript(plan: ObsScriptScene[], opts: { title: string; width?: number; height?: number; fps?: number }): string {
  const width = opts.width ?? 1920;
  const height = opts.height ?? 1080;
  const fps = opts.fps ?? 30;
  const planLua = plan.map((scene) =>
    `  { scene = ${luaStr(scene.name)}, sources = {\n` +
    scene.sources.map((s) => `    { name = ${luaStr(s.name)}, url = ${luaStr(s.url)}, key = ${luaStr(s.key)} },\n`).join('') +
    '  } },\n').join('');

  return `-- ScoreSync OBS scenes: ${opts.title.replace(/[\r\n]/g, ' ')}
-- Generated ${new Date().toISOString()} by the ScoreSync HUD page.
-- In OBS: Tools > Scripts > + > pick this file, then press "Apply ScoreSync scenes".
-- Run it again any time: sources that already show the same overlay are
-- updated in place, nothing is duplicated, nothing else is touched.

obs = obslua

local WIDTH, HEIGHT, FPS = ${width}, ${height}, ${fps}

local PLAN = {
${planLua}}

local function url_param(url, name)
  local v = url:match("[?&]" .. name .. "=([^&#]*)")
  if not v then return "" end
  v = v:gsub("%+", " "):gsub("%%(%x%x)", function(h) return string.char(tonumber(h, 16)) end)
  return v
end

-- Same rule as overlayKeyOf in the website: view | panel | Designer layout id.
local function overlay_key(url)
  if not url or url == "" then return "" end
  local path = url:match("^[^?#]*") or ""
  local layout = path:match("/o/([^/?#]+)")
  if not path:find("/public/", 1, true) and not layout then return "" end
  return url_param(url, "view") .. "|" .. url_param(url, "panel") .. "|" .. (layout or "")
end

local function browser_sources()
  local found = {}
  local list = obs.obs_enum_sources()
  if list then
    for _, src in ipairs(list) do
      if obs.obs_source_get_unversioned_id(src) == "browser_source" then
        local settings = obs.obs_source_get_settings(src)
        local url = obs.obs_data_get_string(settings, "url")
        obs.obs_data_release(settings)
        table.insert(found, { name = obs.obs_source_get_name(src), url = url, key = overlay_key(url) })
      end
    end
    obs.source_list_release(list)
  end
  return found
end

local function browser_settings(url)
  local s = obs.obs_data_create()
  obs.obs_data_set_string(s, "url", url)
  obs.obs_data_set_int(s, "width", WIDTH)
  obs.obs_data_set_int(s, "height", HEIGHT)
  obs.obs_data_set_bool(s, "fps_custom", true)
  obs.obs_data_set_int(s, "fps", FPS)
  -- Keep the page running while its scene is hidden: a restart would load
  -- the overlay and all its pictures again on every scene switch.
  obs.obs_data_set_bool(s, "shutdown", false)
  obs.obs_data_set_bool(s, "restart_when_active", false)
  return s
end

local function get_scene(name)
  local src = obs.obs_get_source_by_name(name)
  if src then
    local is_scene = obs.obs_source_get_unversioned_id(src) == "scene"
    obs.obs_source_release(src)
    if not is_scene then return nil, "a source named \\"" .. name .. "\\" exists and is not a scene" end
  else
    local created = obs.obs_scene_create(name)
    obs.obs_scene_release(created)
  end
  src = obs.obs_get_source_by_name(name)
  if not src then return nil, "could not create scene \\"" .. name .. "\\"" end
  return src, nil
end

local function apply()
  local existing = browser_sources()
  local claimed = {}
  local made, updated, added, problems = 0, 0, 0, {}

  -- Which existing source each planned link uses: the same link first, then
  -- one showing the same overlay, then a new source.
  local target = {}
  for _, scene in ipairs(PLAN) do
    for _, item in ipairs(scene.sources) do
      if not target[item.name] then
        local pick = nil
        for _, e in ipairs(existing) do
          if not claimed[e.name] and e.url == item.url then pick = e break end
        end
        if not pick and item.key ~= "" then
          for _, e in ipairs(existing) do
            if not claimed[e.name] and e.key == item.key then pick = e break end
          end
        end
        if pick then claimed[pick.name] = true end
        target[item.name] = pick
      end
    end
  end

  local done = {}
  for _, scene in ipairs(PLAN) do
    local scene_src, err = get_scene(scene.scene)
    if not scene_src then
      table.insert(problems, err)
    else
      local sc = obs.obs_scene_from_source(scene_src)
      for _, item in ipairs(scene.sources) do
        local pick = target[item.name]
        local name = pick and pick.name or item.name
        local src = obs.obs_get_source_by_name(name)
        if src and obs.obs_source_get_unversioned_id(src) ~= "browser_source" then
          obs.obs_source_release(src)
          src = nil
          name = item.name .. " (ScoreSync)"
          src = obs.obs_get_source_by_name(name)
        end
        if not done[name] then
          local settings = browser_settings(item.url)
          if src then
            if pick == nil or pick.url ~= item.url then updated = updated + 1 end
            obs.obs_source_update(src, settings)
          else
            src = obs.obs_source_create("browser_source", name, settings, nil)
            made = made + 1
          end
          obs.obs_data_release(settings)
          done[name] = true
        end
        if src then
          if obs.obs_scene_find_source(sc, name) == nil then
            obs.obs_scene_add(sc, src)
            added = added + 1
          end
          obs.obs_source_release(src)
        end
      end
      obs.obs_source_release(scene_src)
    end
  end

  local msg = string.format("ScoreSync: %d new sources, %d updated, %d added to scenes", made, updated, added)
  obs.script_log(obs.LOG_INFO, msg)
  for _, p in ipairs(problems) do obs.script_log(obs.LOG_WARNING, "ScoreSync: " .. p) end
  return msg
end

function script_description()
  local n = 0
  for _, scene in ipairs(PLAN) do n = n + #scene.sources end
  return "<b>ScoreSync OBS scenes</b><br>" .. ${luaStr(opts.title.replace(/[<>]/g, ''))} ..
    "<br>" .. #PLAN .. " scenes, " .. n .. " overlays.<br>Press the button to create or update them. " ..
    "Sources already showing the same overlay are updated, not duplicated."
end

function script_properties()
  local props = obs.obs_properties_create()
  obs.obs_properties_add_button(props, "scoresync_apply", "Apply ScoreSync scenes", function()
    apply()
    return true
  end)
  return props
end
`;
}
