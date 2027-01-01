' Carrega o catálogo e o EPG fora da thread da interface.
' Devolve em `result`: { ok: true, catalog, epg } ou { ok: false, error }.
sub init()
    m.top.functionName = "runTask"
end sub

sub runTask()
    profile = m.top.profile
    if not isAA(profile) then
        m.top.result = { ok: false, error: "Perfil inválido." }
        return
    end if
    if profile.demo = true then
        m.top.result = { ok: true, catalog: demoCatalog(), epg: demoEpg() }
        return
    end if

    catalog = invalid
    if textOf(profile.kind) = "xtream" then
        built = buildXtreamCatalog(profile)
        if built.ok <> true then
            m.top.result = { ok: false, error: textOf(built.error) }
            return
        end if
        catalog = built.catalog
    else
        url = textOf(profile.url)
        if url = "" then
            m.top.result = { ok: false, error: "Informe uma URL M3U válida, começando com http:// ou https://." }
            return
        end if
        response = fetchText(url, 45000)
        if not response.ok then
            m.top.result = { ok: false, error: "O servidor respondeu " + textOf(response.status) + ". Confira o endereço da lista." }
            return
        end if
        body = response.body
        if body = invalid then body = ""
        if Len(body) > 12 * 1024 * 1024 then body = Left(body, 12 * 1024 * 1024)
        entries = parseM3u(body, 15000)
        if entries.Count() = 0 then
            m.top.result = { ok: false, error: "Nenhum canal encontrado na lista. Confira se o link é uma lista M3U válida." }
            return
        end if
        catalog = catalogFromEntries(entries)
    end if

    epg = invalid
    epgUrl = ""
    if textOf(profile.kind) = "xtream" then
        epgUrl = normalizeServer(profile.server) + "/xmltv.php?username=" + encodeQuery(profile.username) + "&password=" + encodeQuery(profile.password)
    else if textOf(profile.epgUrl) <> "" then
        epgUrl = textOf(profile.epgUrl)
    end if
    if epgUrl <> "" then
        res = fetchText(epgUrl, 45000)
        if res.ok and res.body <> invalid and res.body <> "" then
            text = res.body
            if Len(text) > 6 * 1024 * 1024 then text = Left(text, 6 * 1024 * 1024)
            epg = parseXmltv(text, 8000)
        end if
    end if

    m.top.result = { ok: true, catalog: catalog, epg: epg }
end sub
