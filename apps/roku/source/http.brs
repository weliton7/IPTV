' HTTP assíncrono com timeout. Devolve { ok, status, body }.
function fetchText(url as string, timeoutMs as integer) as object
    port = CreateObject("roMessagePort")
    transfer = CreateObject("roUrlTransfer")
    transfer.SetMessagePort(port)
    transfer.SetUrl(url)
    transfer.SetRequestHeader("Accept", "*/*")
    if not transfer.AsyncGetToString() then
        return { ok: false, status: 0, body: "" }
    end if
    event = wait(timeoutMs, port)
    if type(event) = "roUrlEvent" then
        code = event.GetResponseCode()
        return { ok: (code >= 200 and code < 300), status: code, body: event.getString() }
    end if
    transfer.AsyncCancel()
    return { ok: false, status: 0, body: "" }
end function

' POST JSON com timeout (ativação pelo painel). Devolve { ok, status, body }.
function postJson(url as string, headers as object, body as string, timeoutMs as integer) as object
    port = CreateObject("roMessagePort")
    transfer = CreateObject("roUrlTransfer")
    transfer.SetMessagePort(port)
    transfer.SetUrl(url)
    if isAA(headers) then
        for each name in headers.Keys()
            transfer.SetRequestHeader(textOf(name), textOf(headers[name]))
        end for
    end if
    if not transfer.AsyncPostFromString(body) then
        return { ok: false, status: 0, body: "" }
    end if
    event = wait(timeoutMs, port)
    if type(event) = "roUrlEvent" then
        code = event.GetResponseCode()
        return { ok: (code >= 200 and code < 300), status: code, body: event.GetString() }
    end if
    transfer.AsyncCancel()
    return { ok: false, status: 0, body: "" }
end function

' Codifica parâmetros de URL (usuário/senha de Xtream).
function encodeQuery(value as string) as string
    out = ""
    hex = "0123456789ABCDEF"
    for i = 1 to Len(value)
        code = Asc(Mid(value, i, 1))
        ch = Mid(value, i, 1)
        if (code >= 48 and code <= 57) or (code >= 65 and code <= 90) or (code >= 97 and code <= 122) or ch = "-" or ch = "_" or ch = "." or ch = "~" then
            out = out + ch
        else
            out = out + "%" + Mid(hex, Int(code / 16) + 1, 1) + Mid(hex, code mod 16 + 1, 1)
        end if
    end for
    return out
end function

' Busca o valor de um atributo ATTR="valor" numa linha de #EXTINF.
function readAttr(line as string, name as string) as string
    needle = LCase(name) + "=" + Chr(34)
    atPos = Instr(1, LCase(line), needle)
    if atPos = 0 then return ""
    start = atPos + Len(needle)
    endAt = Instr(start, line, Chr(34))
    if endAt = 0 then return ""
    return Mid(line, start, endAt - start)
end function

' Nome depois da primeira vírgula fora de aspas.
function readM3uName(line as string) as string
    quoted = false
    for i = 1 to Len(line)
        ch = Mid(line, i, 1)
        if ch = Chr(34) then
            quoted = not quoted
        else if ch = "," and not quoted then
            return Trim(Mid(line, i + 1))
        end if
    end for
    return ""
end function

' Parser M3U incremental simples, com teto de entradas.
function parseM3u(text as string, maxEntries as integer) as object
    entries = []
    lines = text.Split(Chr(10))
    pending = invalid
    for each raw in lines
        line = Trim(raw)
        if line = "" then
            ' ignora linha vazia
        else if Asc(line) = 35 then
            if LCase(Left(line, 7)) = "#extinf" then
                pending = {
                    name: readM3uName(line),
                    attrs: {
                        logo: readAttr(line, "tvg-logo"),
                        group: readAttr(line, "group-title"),
                        tvgId: readAttr(line, "tvg-id")
                    }
                }
            else if LCase(Left(line, 8)) = "#extgrp:" and pending <> invalid then
                pending.attrs.group = Trim(Mid(line, 9))
            end if
        else if pending <> invalid then
            if LCase(Left(line, 7)) = "http://" or LCase(Left(line, 8)) = "https://" then
                entries.push({
                    name: pending.name,
                    url: line,
                    logo: pending.attrs.logo,
                    group: pending.attrs.group,
                    tvgId: pending.attrs.tvgId
                })
                pending = invalid
                if entries.Count() >= maxEntries then exit for
            end if
        end if
    end for
    return entries
end function
