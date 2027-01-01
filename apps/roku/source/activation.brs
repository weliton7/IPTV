' Ativação pelo painel de gerenciamento (Supabase), mesma regra do app web:
' o aparelho envia o próprio código para a função ativar_dispositivo e recebe
' a conexão (Xtream ou lista M3U) cadastrada no painel.

function rawText(value as dynamic) as string
    if value = invalid then return ""
    t = type(value)
    if t = "String" or t = "roString" then return value
    return ""
end function

function isHttpUrl(value as string) as boolean
    v = LCase(Trim(value))
    return Left(v, 7) = "http://" or Left(v, 8) = "https://"
end function

function hexOf(value as integer) as string
    digits = "0123456789ABCDEF"
    n = value
    if n < 0 then n = -n
    if n = 0 then return "0"
    out = ""
    while n > 0
        out = Mid(digits, (n mod 16) + 1, 1) + out
        n = Int(n / 16)
    end while
    return out
end function

' Mantém só letras maiúsculas, números, hífen, dois-pontos e ponto.
function cleanDeviceCode(value as dynamic) as string
    raw = UCase(textOf(value))
    out = ""
    for i = 1 to Len(raw)
        ch = Mid(raw, i, 1)
        if (ch >= "A" and ch <= "Z") or (ch >= "0" and ch <= "9") or ch = "-" or ch = ":" or ch = "." then
            out = out + ch
        end if
    end for
    return out
end function

' Código do aparelho: RKU-<ID do Roku>. Sem ID, usa o TV-XXXXXXXX guardado no registro.
function rokuDeviceId() as string
    raw = ""
    info = CreateObject("roDeviceInfo")
    if info <> invalid then
        raw = cleanDeviceCode(info.GetDeviceID())
    end if
    if Len(raw) >= 4 then return "RKU-" + raw
    saved = cleanDeviceCode(storageRead("deviceId", ""))
    if Len(saved) >= 4 then return saved
    generated = "TV-" + hexOf(CreateObject("roDateTime").AsSeconds())
    storageWrite("deviceId", generated)
    return generated
end function

function activationError(message as string) as object
    return { status: "error", error: message, profile: invalid }
end function

' Monta o perfil local a partir de uma linha devolvida pelo painel.
function activationProfileFromRow(row as dynamic) as object
    if not isAA(row) then return activationError("O painel de gerenciamento respondeu com dados inválidos.")
    if textOf(row.tipo) = "m3u" then
        url = textOf(row.lista_m3u)
        if not isHttpUrl(url) then
            return activationError("O cadastro desta TV está incompleto (link da lista M3U). Avise o suporte.")
        end if
        profile = { id: "ativado", name: "Minha conta", kind: "m3u", url: url, createdAt: 0 }
        epg = textOf(row.epg_url)
        if epg <> "" and isHttpUrl(epg) then profile.epgUrl = epg
        return { status: "active", error: "", profile: profile }
    end if
    usuario = textOf(row.usuario_iptv)
    senha = rawText(row.senha_iptv)
    servidor = normalizeServer(textOf(row.servidor_url))
    if usuario = "" or senha = "" or not isHttpUrl(servidor) then
        return activationError("O cadastro desta TV está incompleto (usuário, senha ou servidor). Avise o suporte.")
    end if
    profile = {
        id: "ativado",
        name: "Minha conta",
        kind: "xtream",
        server: servidor,
        username: usuario,
        password: senha,
        createdAt: 0
    }
    return { status: "active", error: "", profile: profile }
end function

' Lista vazia (HTTP 200) = aparelho não cadastrado ou TV/servidor inativo no painel.
function parseActivationData(data as dynamic) as object
    rows = []
    if isArray(data) then
        rows = data
    else if isAA(data) then
        rows = [data]
    else if data <> invalid then
        return activationError("O painel de gerenciamento respondeu com dados inválidos.")
    end if
    if rows.Count() = 0 then return { status: "blocked", error: "", profile: invalid }
    return activationProfileFromRow(rows[0])
end function

function parseActivationResult(statusCode as integer, body as string) as object
    if statusCode = 0 then
        return activationError("Não foi possível conectar ao painel de gerenciamento. Verifique a internet da TV.")
    end if
    if statusCode = 404 then
        return activationError("A função de ativação não existe no painel de gerenciamento. Avise o suporte.")
    end if
    if statusCode = 401 or statusCode = 403 then
        return activationError("O painel de gerenciamento recusou a chave do app.")
    end if
    if statusCode < 200 or statusCode >= 300 then
        return activationError("O painel de gerenciamento respondeu " + textOf(statusCode) + ". Tente novamente.")
    end if
    text = body
    if text = invalid then text = ""
    data = invalid
    if Trim(text) <> "" then data = ParseJson(text)
    if data = invalid then return activationError("O painel de gerenciamento respondeu com dados inválidos.")
    return parseActivationData(data)
end function

' Chamada real à função ativar_dispositivo do Supabase.
function requestActivation(deviceId as string) as object
    url = activationUrl()
    key = activationAnonKey()
    if url = "" or key = "" then return activationError("Ativação não configurada neste app.")
    body = FormatJson({ p_mac: deviceId })
    headers = {
        apikey: key,
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        Accept: "application/json"
    }
    res = postJson(url + "/rest/v1/rpc/ativar_dispositivo", headers, body, 12000)
    if not isAA(res) then
        return activationError("Não foi possível conectar ao painel de gerenciamento. Verifique a internet da TV.")
    end if
    status = toNumber(res.status)
    if status = 0 then
        return activationError("Não foi possível conectar ao painel de gerenciamento. Verifique a internet da TV.")
    end if
    return parseActivationResult(status, rawText(res.body))
end function
