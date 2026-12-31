-- Jamaica Studio: atalhos da música e janela de voz.
-- Cria atalhos no OBS e avisa o widget de música do Jamaica Studio que está aberto nele.
-- Se você marcar a opção, abre junto com o OBS uma janela pequena do Chrome que ouve os comandos de voz.
-- Não lê outras teclas, não usa o microfone (quem usa é a janela) e não grava nada.
local obs = obslua
local ffi = require("ffi")

local ACTIONS = {
  { "skip", "Jamaica: pular música" },
  { "back", "Jamaica: voltar música" },
  { "rewind", "Jamaica: retroceder 10 segundos" },
  { "forward", "Jamaica: avançar 10 segundos" },
  { "toggle", "Jamaica: pausar e continuar" },
  { "volumeUp", "Jamaica: aumentar volume" },
  { "volumeDown", "Jamaica: diminuir volume" },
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

-- Janela de voz ---------------------------------------------------------------
local VOICE_URL, VOICE_TITLES = "https://jamaicarp.com/voz", { "Jamaica Voz", "Kash Voz" }  -- o segundo é o nome antigo
local with_obs, user32, shell32 = false, nil, nil
if ffi.os == "Windows" then
  ffi.cdef[[
    void* __stdcall GetTopWindow(void* parent);
    void* __stdcall GetWindow(void* window, unsigned int which);
    int __stdcall GetWindowTextA(void* window, char* text, int size);
    int __stdcall GetClassNameA(void* window, char* text, int size);
    int __stdcall IsWindowVisible(void* window);
    int __stdcall PostMessageA(void* window, unsigned int message, uintptr_t w, intptr_t l);
    void* __stdcall ShellExecuteA(void* window, const char* verb, const char* file, const char* args, const char* dir, int show);
  ]]
  user32, shell32 = ffi.load("user32"), ffi.load("shell32")
end

-- só a janela própria: uma aba comum do Chrome termina com o nome do navegador
local function voice_window()
  local text, window = ffi.new("char[512]"), user32.GetTopWindow(nil)
  while window ~= nil do
    if user32.IsWindowVisible(window) ~= 0 and user32.GetClassNameA(window, text, 512) > 0 and ffi.string(text):find("Chrome_WidgetWin", 1, true) == 1 then
      local n = user32.GetWindowTextA(window, text, 512)
      local title = n > 0 and ffi.string(text, n) or ""
      for _, name in ipairs(VOICE_TITLES) do if title:sub(-#name) == name then return window end end
    end
    window = user32.GetWindow(window, 2)
  end
end

local function open_voice()
  if not user32 or voice_window() then return end
  for _, browser in ipairs({ "chrome.exe", "msedge.exe" }) do
    local r = shell32.ShellExecuteA(nil, "open", browser, "--app=" .. VOICE_URL .. " --window-size=420,460", nil, 4)
    if tonumber(ffi.cast("intptr_t", r)) > 32 then return end
  end
  obs.script_log(obs.LOG_WARNING, "Jamaica: não encontrei o Chrome nem o Edge para abrir a janela de voz.")
end

local function on_event(event)
  if not with_obs then return end
  if event == obs.OBS_FRONTEND_EVENT_FINISHED_LOADING then open_voice()
  elseif event == obs.OBS_FRONTEND_EVENT_EXIT and user32 then
    local window = voice_window()
    if window then user32.PostMessageA(window, 0x0010, 0, 0) end
  end
end

function script_properties()
  local props = obs.obs_properties_create()
  obs.obs_properties_add_bool(props, "voice_with_obs", "Abrir a janela de voz junto com o OBS")
  obs.obs_properties_add_button(props, "voice_open", "Abrir a janela de voz agora", function() open_voice() return false end)
  return props
end

function script_defaults(settings)
  obs.obs_data_set_default_bool(settings, "voice_with_obs", false)
end

function script_update(settings)
  with_obs = obs.obs_data_get_bool(settings, "voice_with_obs")
end

function script_description()
  return "<b>Jamaica Studio: atalhos e voz</b><br>Atalhos: abra Configurações, Teclas de atalho, procure por Jamaica e escolha as teclas.<br>Voz: marque a opção abaixo. A janela que abre ouve o microfone até você fechar."
end

function script_load(settings)
  obs.obs_frontend_add_event_callback(on_event)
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
