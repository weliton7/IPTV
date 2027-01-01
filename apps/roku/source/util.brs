' Funções de apoio do canal Roku (texto, números, datas e classificação).

function isAA(value as dynamic) as boolean
    return type(value) = "roAssociativeArray"
end function

function isArray(value as dynamic) as boolean
    return type(value) = "roArray"
end function

function textOf(value as dynamic) as string
    if value = invalid then return ""
    t = type(value)
    if t = "String" or t = "roString" then return Trim(value)
    if t = "Integer" or t = "LongInteger" or t = "Float" or t = "Double" then return Trim(Str(value))
    if t = "Boolean" then
        if value then return "true" else return "false"
    end if
    return ""
end function

function toNumber(value as dynamic) as integer
    if value = invalid then return 0
    t = type(value)
    if t = "Integer" or t = "LongInteger" or t = "Float" or t = "Double" then return Int(value)
    if t = "String" or t = "roString" then
        clean = ""
        for i = 1 to Len(value)
            ch = Mid(value, i, 1)
            if (ch >= "0" and ch <= "9") or ch = "-" then clean = clean + ch
        end for
        if clean = "" or clean = "-" then return 0
        return StrToI(clean)
    end if
    return 0
end function

function normalizeServer(url as string) as string
    value = Trim(url)
    if value = "" then return ""
    if LCase(Left(value, 7)) <> "http://" and LCase(Left(value, 8)) <> "https://" then value = "http://" + value
    while Right(value, 1) = "/"
        value = Left(value, Len(value) - 1)
    end while
    return value
end function

function containsIgnoreCase(haystack as string, needle as string) as boolean
    if needle = "" then return true
    return Instr(1, LCase(haystack), LCase(needle)) > 0
end function

function slugify(value as string) as string
    out = ""
    for i = 1 to Len(value)
        ch = LCase(Mid(value, i, 1))
        code = Asc(ch)
        if (code >= 97 and code <= 122) or (code >= 48 and code <= 57) then
            out = out + ch
        else if Len(out) > 0 and Right(out, 1) <> "-" then
            out = out + "-"
        end if
    end for
    if out = "" then return "item"
    if Len(out) > 70 then out = Left(out, 70)
    return out
end function

function pad2(value as integer) as string
    if value < 10 then return "0" + Trim(Str(value))
    return Trim(Str(value))
end function

function formatClockSeconds(seconds as double) as string
    total = Int(seconds)
    if total < 0 then total = 0
    hours = Int(total / 3600)
    minutes = Int((total - hours * 3600) / 60)
    secs = total - hours * 3600 - minutes * 60
    if hours > 0 then return Trim(Str(hours)) + ":" + pad2(minutes) + ":" + pad2(secs)
    return pad2(minutes) + ":" + pad2(secs)
end function

function formatClockEpoch(epochSeconds as integer) as string
    dt = CreateObject("roDateTime")
    dt.FromSeconds(epochSeconds)
    dt.ToLocalTime()
    return pad2(dt.GetHours()) + ":" + pad2(dt.GetMinutes())
end function

' Data XMLTV "20260101000000 +0000" -> segundos epoch (UTC).
function parseXmltvDate(raw as string) as integer
    value = Trim(raw)
    if Len(value) < 14 then return 0
    y = StrToI(Mid(value, 1, 4))
    mo = StrToI(Mid(value, 5, 2))
    d = StrToI(Mid(value, 7, 2))
    h = StrToI(Mid(value, 9, 2))
    mi = StrToI(Mid(value, 11, 2))
    s = StrToI(Mid(value, 13, 2))
    dt = CreateObject("roDateTime")
    dt.SetYear(y)
    dt.SetMonth(mo)
    dt.SetDayOfMonth(d)
    dt.SetHours(h)
    dt.SetMinutes(mi)
    dt.SetSeconds(s)
    epoch = dt.AsSeconds()
    spacePos = Instr(1, value, " ")
    if spacePos > 0 then
        offset = Trim(Mid(value, spacePos + 1))
        if Len(offset) >= 5 then
            sign = Mid(offset, 1, 1)
            secs = StrToI(Mid(offset, 2, 2)) * 3600 + StrToI(Mid(offset, 4, 2)) * 60
            if sign = "+" then
                epoch = epoch - secs
            else if sign = "-" then
                epoch = epoch + secs
            end if
        end if
    end if
    return epoch
end function

' --- classificação M3U (mesmas regras da base web) ---

function isSeriesGroup(group as string) as boolean
    g = LCase(group)
    return Instr(1, g, "serie") > 0 or Instr(1, g, "série") > 0 or Instr(1, g, "temporada") > 0 or Instr(1, g, "novela") > 0 or Instr(1, g, "anime") > 0 or Instr(1, g, "dorama") > 0
end function

function isMovieGroup(group as string) as boolean
    g = LCase(group)
    return Instr(1, g, "filme") > 0 or Instr(1, g, "movie") > 0 or Instr(1, g, "vod") > 0 or Instr(1, g, "cinema") > 0 or Instr(1, g, "lançamento") > 0 or Instr(1, g, "lancamento") > 0
end function

function isVideoFile(url as string) as boolean
    u = LCase(url)
    for each ext in [".mp4", ".mkv", ".avi", ".mov", ".webm", ".flv", ".m4v", ".wmv", ".mpg", ".mpeg", ".3gp"]
        if Instr(1, u, ext) > 0 then return true
    end for
    return false
end function

' Detecta episódio "S01E02" ou "1x02" no nome. Devolve { season, episode, index } ou invalid.
function parseEpisodeName(name as string) as object
    upper = UCase(name)
    n = Len(upper)
    for i = 1 to n - 3
        if Mid(upper, i, 1) = "S" then
            j = i + 1
            season = ""
            while j <= n and Mid(upper, j, 1) >= "0" and Mid(upper, j, 1) <= "9"
                season = season + Mid(upper, j, 1)
                j = j + 1
            end while
            if Len(season) > 0 and Len(season) <= 2 then
                k = j
                while k <= n and (Mid(upper, k, 1) = " " or Mid(upper, k, 1) = "." or Mid(upper, k, 1) = "-" or Mid(upper, k, 1) = "_")
                    k = k + 1
                end while
                if k <= n and Mid(upper, k, 1) = "E" then
                    k = k + 1
                    ep = ""
                    while k <= n and Mid(upper, k, 1) >= "0" and Mid(upper, k, 1) <= "9"
                        ep = ep + Mid(upper, k, 1)
                        k = k + 1
                    end while
                    if Len(ep) > 0 and Len(ep) <= 3 then
                        return { season: StrToI(season), episode: StrToI(ep), index: i }
                    end if
                end if
            end if
        end if
    end for
    ' padrão alternativo "1x02"
    for i = 1 to n
        if Mid(upper, i, 1) = "X" and i > 1 and i < n then
            left = ""
            a = i - 1
            while a >= 1 and Mid(upper, a, 1) >= "0" and Mid(upper, a, 1) <= "9"
                left = Mid(upper, a, 1) + left
                a = a - 1
            end while
            right = ""
            b = i + 1
            while b <= n and Mid(upper, b, 1) >= "0" and Mid(upper, b, 1) <= "9"
                right = right + Mid(upper, b, 1)
                b = b + 1
            end while
            if Len(left) > 0 and Len(right) >= 2 then
                return { season: StrToI(left), episode: StrToI(right), index: a + 1 }
            end if
        end if
    end for
    return invalid
end function

function parseYearFromName(name as string) as integer
    n = Len(name)
    for i = 1 to n - 3
        chunk = Mid(name, i, 4)
        ok = true
        for j = 1 to 4
            ch = Mid(chunk, j, 1)
            if ch < "0" or ch > "9" then ok = false
        end for
        if ok then
            year = StrToI(chunk)
            if year >= 1900 and year <= 2099 then return year
        end if
    end for
    return 0
end function

function decodeXmlEntities(value as string) as string
    out = value
    out = Replace(out, "&amp;", "&")
    out = Replace(out, "&lt;", "<")
    out = Replace(out, "&gt;", ">")
    out = Replace(out, "&quot;", Chr(34))
    out = Replace(out, "&apos;", "'")
    out = Replace(out, "&#39;", "'")
    return out
end function
