-- Jamaica Studio: teclas na tela.
-- Lê só as teclas da lista abaixo e entrega para o widget de teclas do Jamaica Studio dentro do OBS.
-- Não grava nada e não envia nada pela internet.
local obs = obslua
local ffi = require("ffi")

local KEYS = {
  W = 0x57, A = 0x41, S = 0x53, D = 0x44, Q = 0x51, E = 0x45, R = 0x52, T = 0x54, F = 0x46, G = 0x47,
  Z = 0x5A, X = 0x58, C = 0x43, V = 0x56, B = 0x42,
  ["1"] = 0x31, ["2"] = 0x32, ["3"] = 0x33, ["4"] = 0x34, ["5"] = 0x35,
  SHIFT = 0x10, CTRL = 0x11, ALT = 0x12, TAB = 0x09, ESC = 0x1B, SPACE = 0x20,
  UP = 0x26, DOWN = 0x28, LEFT = 0x25, RIGHT = 0x27, MOUSE1 = 0x01, MOUSE2 = 0x02,
}
local NAMES = {}
for name in pairs(KEYS) do NAMES[#NAMES + 1] = name end
table.sort(NAMES)

local user32
if ffi.os == "Windows" then
  -- pcall: another script may have declared these already
  pcall(ffi.cdef, "short __stdcall GetAsyncKeyState(int key);")
  pcall(ffi.cdef, "void* __stdcall GetForegroundWindow(void);")
  pcall(ffi.cdef, "int __stdcall GetWindowTextA(void* window, char* text, int size);")
  user32 = ffi.load("user32")
end

local INTERVAL, REPEAT = 16, 60  -- ms between reads; reads between repeats, for a page that was just reloaded
local game, last, waited = "", nil, 0

local function in_game()
  if game == "" then return true end
  local text = ffi.new("char[256]")
  user32.GetWindowTextA(user32.GetForegroundWindow(), text, 256)
  return ffi.string(text):lower():find(game, 1, true) ~= nil
end

local function send(json)
  local sources = obs.obs_enum_sources()
  if sources == nil then return end
  for _, source in ipairs(sources) do
    if obs.obs_source_get_unversioned_id(source) == "browser_source" then
      local settings = obs.obs_source_get_settings(source)
      local url = obs.obs_data_get_string(settings, "url") or ""
      obs.obs_data_release(settings)
      if url:find("/overlay/keyboard/", 1, true) then
        local data = obs.calldata_create()
        obs.calldata_set_string(data, "eventName", "kashKeys")
        obs.calldata_set_string(data, "jsonString", json)
        obs.proc_handler_call(obs.obs_source_get_proc_handler(source), "javascript_event", data)
        obs.calldata_destroy(data)
      end
    end
  end
  obs.source_list_release(sources)
end

local function tick()
  local down = {}
  if in_game() then
    for _, name in ipairs(NAMES) do
      if user32.GetAsyncKeyState(KEYS[name]) < 0 then down[#down + 1] = '"' .. name .. '"' end
    end
  end
  local json = '{"keys":[' .. table.concat(down, ",") .. "]}"
  waited = waited + 1
  if json == last and waited < REPEAT then return end
  last, waited = json, 0
  send(json)
end

function script_description()
  if not user32 then return "Jamaica Studio: este script só funciona no Windows." end
  return "<b>Jamaica Studio: teclas na tela</b><br>Pronto! Agora adicione a URL da página Teclas em uma fonte Navegador.<br>Lê só as teclas do jogo, não grava e não envia nada pela internet."
end

function script_properties()
  local p = obs.obs_properties_create()
  local t = obs.obs_properties_add_text(p, "game", "Só nesta janela", obs.OBS_TEXT_DEFAULT)
  obs.obs_property_set_long_description(t, "Parte do nome da janela do jogo, por exemplo FiveM. Vazio: mostra as teclas em qualquer janela.")
  return p
end

function script_update(settings)
  game = (obs.obs_data_get_string(settings, "game") or ""):lower():match("^%s*(.-)%s*$")
end

function script_load() if user32 then obs.timer_add(tick, INTERVAL) end end
function script_unload() if user32 then obs.timer_remove(tick); send('{"keys":[]}') end end
