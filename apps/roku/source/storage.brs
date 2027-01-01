' Persistência local do canal Roku em roRegistrySection.
' Guarda só perfil, preferências, favoritos, histórico e hash do PIN.
' Catálogo e EPG ficam em memória nesta versão.

function registrySectionName() as string
    return "leveiptv"
end function

function storageRead(key as string, fallback as dynamic) as dynamic
    sec = CreateObject("roRegistrySection", registrySectionName())
    if sec.Exists(key) then
        raw = sec.Read(key)
        if raw <> "" then
            parsed = ParseJson(raw)
            if parsed <> invalid then return parsed
        end if
    end if
    return fallback
end function

sub storageWrite(key as string, value as dynamic)
    sec = CreateObject("roRegistrySection", registrySectionName())
    sec.Write(key, FormatJson(value))
    sec.Flush()
end sub

sub storageDelete(key as string)
    sec = CreateObject("roRegistrySection", registrySectionName())
    if sec.Exists(key) then sec.Delete(key)
    sec.Flush()
end sub

' --- preferências ---

function defaultPrefs() as object
    return {
        quality: "auto",
        subtitles: true,
        autoplayNext: true,
        parentalEnabled: false,
        parentalMaxRating: 14,
        blockedGroups: []
    }
end function

function loadPrefs() as object
    prefs = defaultPrefs()
    saved = storageRead("prefs", invalid)
    if isAA(saved) then
        for each key in saved.Keys()
            prefs[key] = saved[key]
        end for
    end if
    if not isArray(prefs.blockedGroups) then prefs.blockedGroups = []
    return prefs
end function

sub savePrefs(prefs as object)
    storageWrite("prefs", prefs)
end sub

' --- favoritos ---

function loadFavorites() as object
    favs = storageRead("favorites", [])
    if not isArray(favs) then return []
    return favs
end function

' Os ids já são únicos ("channel:...", "movie:...", "serie:...").
function isFavorite(id as string) as boolean
    for each item in loadFavorites()
        if textOf(item) = id then return true
    end for
    return false
end function

' Devolve true quando adicionou e false quando removeu.
function toggleFavorite(id as string) as boolean
    favs = loadFavorites()
    out = []
    found = false
    for each item in favs
        if textOf(item) = id then
            found = true
        else
            out.push(item)
        end if
    end for
    if not found then out.unshift(id)
    storageWrite("favorites", out)
    return not found
end function

' --- histórico / continuar assistindo ---

function loadHistory() as object
    history = storageRead("history", [])
    if not isArray(history) then return []
    return history
end function

sub saveHistory(entry as object, position as double, duration as double)
    history = loadHistory()
    out = []
    for each existing in history
        sameKind = textOf(existing.kind) = textOf(entry.kind)
        sameRef = textOf(existing.refId) = textOf(entry.refId)
        if not (sameKind and sameRef) then out.push(existing)
    end for
    record = {
        kind: textOf(entry.kind),
        refId: textOf(entry.refId),
        title: textOf(entry.title),
        subtitle: textOf(entry.subtitle),
        seriesId: textOf(entry.seriesId),
        season: toNumber(entry.season),
        episode: toNumber(entry.episode),
        position: position,
        duration: duration,
        updatedAt: CreateObject("roDateTime").AsSeconds()
    }
    out.unshift(record)
    if out.Count() > 60 then out = out.Slice(0, 60)
    storageWrite("history", out)
end sub

function historyEntry(kind as string, refId as string) as dynamic
    for each existing in loadHistory()
        if textOf(existing.kind) = kind and textOf(existing.refId) = refId then return existing
    end for
    return invalid
end function

' --- PIN parental (HMAC-SHA256 com chave fixa; nunca guarda o PIN em texto) ---

function hashPin(pin as string) as string
    key = CreateObject("roByteArray")
    key.FromAsciiString("leveiptv:pin:v1")
    hmac = CreateObject("roHMAC")
    if not hmac.Setup("sha256", key) then return ""
    data = CreateObject("roByteArray")
    data.FromAsciiString("leveiptv:" + pin)
    digest = hmac.Process(data)
    if digest = invalid then return ""
    return LCase(digest.ToHexString())
end function

function verifyPin(pin as string) as boolean
    saved = storageRead("pinHash", "")
    if type(saved) <> "String" and type(saved) <> "roString" then return false
    if saved = "" then return false
    return hashPin(pin) = saved
end function
