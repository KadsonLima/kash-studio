-- Kash Studio: atalhos da música.
-- Cria atalhos no OBS e avisa o widget de música do Kash Studio que está aberto nele.
-- Não lê outras teclas e não grava nada.
local obs = obslua

local ACTIONS = {
  { "skip", "Kash: pular música" },
  { "back", "Kash: voltar música" },
  { "rewind", "Kash: retroceder 10 segundos" },
  { "forward", "Kash: avançar 10 segundos" },
  { "toggle", "Kash: pausar e continuar" },
  { "volumeUp", "Kash: aumentar volume" },
  { "volumeDown", "Kash: diminuir volume" },
}
local ids, presses = {}, 0
math.randomseed(os.time())
local session = os.time() .. "-" .. math.random(100000, 999999)

local function send(action)
  presses = presses + 1
  local json = '{"id":"' .. session .. "-" .. presses .. '","action":"' .. action .. '"}'
  local sources = obs.obs_enum_sources()
  if sources == nil then return end
  for _, source in ipairs(sources) do
    if obs.obs_source_get_unversioned_id(source) == "browser_source" then
      local settings = obs.obs_source_get_settings(source)
      local url = obs.obs_data_get_string(settings, "url") or ""
      obs.obs_data_release(settings)
      if url:find("/overlay/music/", 1, true) then
        local data = obs.calldata_create()
        obs.calldata_set_string(data, "eventName", "kashMusic")
        obs.calldata_set_string(data, "jsonString", json)
        obs.proc_handler_call(obs.obs_source_get_proc_handler(source), "javascript_event", data)
        obs.calldata_destroy(data)
      end
    end
  end
  obs.source_list_release(sources)
end

function script_description()
  return "<b>Kash Studio: atalhos da música</b><br>Pronto! Agora abra Configurações, Teclas de atalho, procure por Kash e escolha as teclas."
end

function script_load(settings)
  for _, a in ipairs(ACTIONS) do
    local action = a[1]
    local id = obs.obs_hotkey_register_frontend("kash_music_" .. action, a[2], function(pressed) if pressed then send(action) end end)
    ids[action] = id
    local saved = obs.obs_data_get_array(settings, "kash_music_" .. action)
    obs.obs_hotkey_load(id, saved)
    obs.obs_data_array_release(saved)
  end
end

function script_save(settings)
  for action, id in pairs(ids) do
    local keys = obs.obs_hotkey_save(id)
    obs.obs_data_set_array(settings, "kash_music_" .. action, keys)
    obs.obs_data_array_release(keys)
  end
end
