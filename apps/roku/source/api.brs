' Camada de dados do canal Roku: catálogo M3U, Xtream, EPG e demonstração.
' Os contratos são os mesmos da base web (apps/web/src/data e packages/core).

' --- EPG (XMLTV) ---

function readTagAttr(block as string, name as string) as string
    needle = name + "=" + Chr(34)
    atPos = Instr(1, block, needle)
    if atPos = 0 then return ""
    start = atPos + Len(needle)
    endAt = Instr(start, block, Chr(34))
    if endAt = 0 then return ""
    return Mid(block, start, endAt - start)
end function

function readTagText(block as string, tagStart as string) as string
    atPos = Instr(1, block, tagStart)
    if atPos = 0 then return ""
    openEnd = Instr(atPos, block, ">")
    if openEnd = 0 then return ""
    closePos = Instr(openEnd, block, "</")
    if closePos = 0 then return ""
    return decodeXmlEntities(Trim(Mid(block, openEnd + 1, closePos - openEnd - 1)))
end function

sub sortByStart(list as object)
    if not isArray(list) then return
    n = list.Count()
    for i = 1 to n - 1
        current = list[i]
        j = i - 1
        while j >= 0 and list[j].start > current.start
            list[j + 1] = list[j]
            j = j - 1
        end while
        list[j + 1] = current
    end for
end sub

function parseXmltv(text as string, maxProgrammes as integer) as object
    channels = {}
    byChannel = {}
    scanPos = 1
    while true
        startPos = Instr(scanPos, text, "<channel ")
        if startPos = 0 then exit while
        endPos = Instr(startPos, text, "</channel>")
        if endPos = 0 then exit while
        block = Mid(text, startPos, endPos - startPos)
        id = readTagAttr(block, "id")
        if id <> "" then channels[id] = readTagText(block, "<display-name")
        scanPos = endPos + 10
    end while

    now = CreateObject("roDateTime").AsSeconds()
    minTime = now - 86400
    maxTime = now + 7 * 86400
    count = 0
    scanPos = 1
    while count < maxProgrammes
        startPos = Instr(scanPos, text, "<programme ")
        if startPos = 0 then exit while
        endPos = Instr(startPos, text, "</programme>")
        if endPos = 0 then exit while
        block = Mid(text, startPos, endPos - startPos)
        scanPos = endPos + 12
        ch = readTagAttr(block, "channel")
        startTime = parseXmltvDate(readTagAttr(block, "start"))
        stopTime = parseXmltvDate(readTagAttr(block, "stop"))
        if ch <> "" and startTime > 0 and stopTime > startTime and stopTime > minTime and startTime < maxTime then
            item = {
                channel: ch,
                start: startTime,
                stop: stopTime,
                title: readTagText(block, "<title"),
                description: readTagText(block, "<desc")
            }
            list = byChannel[ch]
            if list = invalid then
                list = []
                byChannel[ch] = list
            end if
            list.push(item)
            count = count + 1
        end if
    end while
    for each ch in byChannel.Keys()
        sortByStart(byChannel[ch])
    end for
    return { channels: channels, byChannel: byChannel }
end function

function currentProgramme(list as dynamic) as dynamic
    if not isArray(list) then return invalid
    now = CreateObject("roDateTime").AsSeconds()
    for each item in list
        if item.start <= now and item.stop > now then return item
    end for
    return invalid
end function

function nextProgramme(list as dynamic) as dynamic
    if not isArray(list) then return invalid
    now = CreateObject("roDateTime").AsSeconds()
    for each item in list
        if item.start > now then return item
    end for
    return invalid
end function

' --- Xtream Codes ---

function categoryMap(categories as dynamic) as object
    map = {}
    if isArray(categories) then
        for each cat in categories
            if isAA(cat) then map[textOf(cat.category_id)] = textOf(cat.category_name)
        end for
    end if
    return map
end function

function xtreamApi(base as string, user as string, pass as string, action as string, extra as string) as dynamic
    url = base + "/player_api.php?username=" + encodeQuery(user) + "&password=" + encodeQuery(pass)
    if action <> "" then url = url + "&action=" + action
    if extra <> "" then url = url + "&" + extra
    res = fetchText(url, 25000)
    if not res.ok then return invalid
    return ParseJson(res.body)
end function

function xtreamLogin(base as string, user as string, pass as string) as object
    data = xtreamApi(base, user, pass, "", "")
    if not isAA(data) then return { ok: false, error: "Não foi possível conectar ao servidor. Verifique a internet e o endereço." }
    info = data.user_info
    if not isAA(info) then return { ok: false, error: "O endereço respondeu, mas não é uma API Xtream (retornou uma página, não dados). Confirme o endereço com o provedor." }
    auth = 0
    if info.auth <> invalid then auth = toNumber(info.auth)
    status = LCase(textOf(info.status))
    if status = "expired" then return { ok: false, error: "A conta expirou. Renove com o provedor." }
    expires = 0
    if info.exp_date <> invalid then expires = toNumber(info.exp_date)
    now = CreateObject("roDateTime").AsSeconds()
    if expires > 0 and expires <= now then return { ok: false, error: "A conta expirou. Renove com o provedor." }
    if auth <> 1 then return { ok: false, error: "Usuário ou senha recusados pelo servidor." }
    if status <> "" and status <> "active" then return { ok: false, error: "Conta bloqueada ou desativada pelo provedor." }
    return { ok: true, account: { status: info.status, isTrial: toNumber(info.is_trial) = 1, expiresAt: expires } }
end function

function buildXtreamCatalog(profile as object) as object
    base = normalizeServer(profile.server)
    user = profile.username
    pass = profile.password
    login = xtreamLogin(base, user, pass)
    if not login.ok then return { ok: false, error: login.error }

    liveNames = categoryMap(xtreamApi(base, user, pass, "get_live_categories", ""))
    vodNames = categoryMap(xtreamApi(base, user, pass, "get_vod_categories", ""))
    seriesNames = categoryMap(xtreamApi(base, user, pass, "get_series_categories", ""))
    livePaths = "/live/" + encodeQuery(user) + "/" + encodeQuery(pass) + "/"
    moviePaths = "/movie/" + encodeQuery(user) + "/" + encodeQuery(pass) + "/"
    seriesPaths = "/series/" + encodeQuery(user) + "/" + encodeQuery(pass) + "/"

    channels = []
    liveStreams = xtreamApi(base, user, pass, "get_live_streams", "")
    if isArray(liveStreams) then
        for each stream in liveStreams
            name = textOf(stream.name)
            if name <> "" and stream.stream_id <> invalid then
                group = "Canais"
                catName = liveNames[textOf(stream.category_id)]
                if catName <> invalid and catName <> "" then group = catName
                num = channels.Count() + 1
                if stream.num <> invalid then
                    n = toNumber(stream.num)
                    if n > 0 then num = n
                end if
                channels.push({
                    id: "channel:" + textOf(stream.stream_id),
                    name: name,
                    logo: textOf(stream.stream_icon),
                    group: group,
                    url: base + livePaths + textOf(stream.stream_id) + ".m3u8",
                    number: num,
                    tvgId: textOf(stream.epg_channel_id)
                })
            end if
        end for
    end if

    movies = []
    vodStreams = xtreamApi(base, user, pass, "get_vod_streams", "")
    if isArray(vodStreams) then
        for each stream in vodStreams
            name = textOf(stream.name)
            if name <> "" and stream.stream_id <> invalid then
                group = "Filmes"
                catName = vodNames[textOf(stream.category_id)]
                if catName <> invalid and catName <> "" then group = catName
                ext = textOf(stream.container_extension)
                if ext = "" then ext = "mp4"
                movies.push({
                    id: "movie:" + textOf(stream.stream_id),
                    name: name,
                    logo: textOf(stream.stream_icon),
                    group: group,
                    url: base + moviePaths + textOf(stream.stream_id) + "." + ext,
                    year: toNumber(stream.year),
                    rating: textOf(stream.rating)
                })
            end if
        end for
    end if

    series = []
    seriesList = xtreamApi(base, user, pass, "get_series", "")
    if isArray(seriesList) then
        for each item in seriesList
            name = textOf(item.name)
            if name <> "" and item.series_id <> invalid then
                group = "Séries"
                catName = seriesNames[textOf(item.category_id)]
                if catName <> invalid and catName <> "" then group = catName
                series.push({
                    id: "serie:" + textOf(item.series_id),
                    name: name,
                    logo: textOf(item.cover),
                    group: group,
                    plot: textOf(item.plot),
                    year: toNumber(item.year),
                    seasons: []
                })
            end if
        end for
    end if

    if channels.Count() = 0 and movies.Count() = 0 and series.Count() = 0 then
        return { ok: false, error: "A conta conectou, mas não retornou canais ou catálogo. Confira se a assinatura está ativa." }
    end if
    return { ok: true, catalog: finalizeCatalog(channels, movies, series) }
end function

function loadSeriesEpisodes(profile as object, serie as object) as object
    if serie.seasons <> invalid and serie.seasons.Count() > 0 then return serie
    if profile.kind <> "xtream" then return serie
    base = normalizeServer(profile.server)
    user = profile.username
    pass = profile.password
    seriesId = Replace(serie.id, "serie:", "")
    info = xtreamApi(base, user, pass, "get_series_info", "series_id=" + encodeQuery(seriesId))
    if not isAA(info) or not isAA(info.episodes) then return serie
    paths = "/series/" + encodeQuery(user) + "/" + encodeQuery(pass) + "/"
    bySeason = {}
    for each seasonKey in info.episodes.Keys()
        episodes = info.episodes[seasonKey]
        if isArray(episodes) then
            for each ep in episodes
                seasonNum = toNumber(seasonKey)
                if ep.season <> invalid then seasonNum = toNumber(ep.season)
                epNum = toNumber(ep.episode_num)
                title = textOf(ep.title)
                if title = "" then title = "Episódio " + textOf(epNum)
                ext = textOf(ep.container_extension)
                if ext = "" then ext = "mp4"
                episode = {
                    id: "ep:" + textOf(ep.id),
                    title: title,
                    season: seasonNum,
                    episode: epNum,
                    url: base + paths + textOf(ep.id) + "." + ext
                }
                list = bySeason[Trim(Str(seasonNum))]
                if list = invalid then
                    list = []
                    bySeason[Trim(Str(seasonNum))] = list
                end if
                list.push(episode)
            end for
        end if
    end for
    seasons = []
    for each key in bySeason.Keys()
        episodes = bySeason[key]
        sortEpisodes(episodes)
        seasons.push({ number: toNumber(key), episodes: episodes })
    end for
    serie.seasons = seasons
    if serie.plot = "" and isAA(info.info) then serie.plot = textOf(info.info.plot)
    return serie
end function

sub sortEpisodes(list as object)
    n = list.Count()
    for i = 1 to n - 1
        current = list[i]
        j = i - 1
        while j >= 0 and list[j].episode > current.episode
            list[j + 1] = list[j]
            j = j - 1
        end while
        list[j + 1] = current
    end for
end sub

' --- Catálogo M3U ---

sub addEpisodeToSerie(serie as object, episode as object)
    season = invalid
    for each item in serie.seasons
        if item.number = episode.season then
            season = item
            exit for
        end if
    end for
    if season = invalid then
        season = { number: episode.season, episodes: [] }
        serie.seasons.push(season)
    end if
    season.episodes.push(episode)
end sub

function catalogFromEntries(entries as object) as object
    channels = []
    movies = []
    seriesByKey = {}
    channelNumber = 0
    index = 0
    for each entry in entries
        index = index + 1
        group = textOf(entry.group)
        if group = "" then group = "Sem categoria"
        marker = parseEpisodeName(entry.name)
        if marker <> invalid or isSeriesGroup(group) then
            if marker <> invalid then
                title = Trim(Left(entry.name, marker.index - 1))
                if title = "" then title = entry.name
                seasonNum = marker.season
                epNum = marker.episode
            else
                title = entry.name
                seasonNum = 1
                epNum = 0
            end if
            key = slugify(title) + "|" + slugify(group)
            if seriesByKey[key] = invalid then
                seriesByKey[key] = {
                    id: "serie:" + slugify(title) + ":" + Trim(Str(seriesByKey.Count())),
                    name: title,
                    logo: textOf(entry.logo),
                    group: group,
                    plot: "",
                    year: parseYearFromName(entry.name),
                    seasons: []
                }
            end if
            serie = seriesByKey[key]
            if serie.logo = "" then serie.logo = textOf(entry.logo)
            addEpisodeToSerie(serie, {
                id: "ep:" + Trim(Str(index)) + ":" + slugify(entry.name),
                title: entry.name,
                season: seasonNum,
                episode: epNum,
                url: entry.url
            })
        else if isMovieGroup(group) or isVideoFile(entry.url) then
            movies.push({
                id: "movie:" + Trim(Str(index)) + ":" + slugify(entry.name),
                name: entry.name,
                logo: textOf(entry.logo),
                group: group,
                url: entry.url,
                year: parseYearFromName(entry.name)
            })
        else
            channelNumber = channelNumber + 1
            channels.push({
                id: "channel:" + Trim(Str(index)) + ":" + slugify(entry.name),
                name: entry.name,
                logo: textOf(entry.logo),
                group: group,
                url: entry.url,
                number: channelNumber,
                tvgId: textOf(entry.tvgId)
            })
        end if
    end for
    series = []
    for each key in seriesByKey.Keys()
        serie = seriesByKey[key]
        for each season in serie.seasons
            sortEpisodes(season.episodes)
        end for
        series.push(serie)
    end for
    return finalizeCatalog(channels, movies, series)
end function

function sortedGroupList(map as object) as object
    keys = map.Keys()
    keys.Sort()
    return keys
end function

function finalizeCatalog(channels as object, movies as object, series as object) as object
    liveGroups = {}
    for each item in channels
        liveGroups[textOf(item.group)] = true
    end for
    movieGroups = {}
    for each item in movies
        movieGroups[textOf(item.group)] = true
    end for
    seriesGroups = {}
    for each item in series
        seriesGroups[textOf(item.group)] = true
    end for
    return {
        channels: channels,
        movies: movies,
        series: series,
        groups: {
            live: sortedGroupList(liveGroups),
            movies: sortedGroupList(movieGroups),
            series: sortedGroupList(seriesGroups)
        },
        loadedAt: CreateObject("roDateTime").AsSeconds()
    }
end function

' --- Demonstração (mesmos streams públicos de teste da base web) ---

function demoCatalog() as object
    hlsA = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
    hlsB = "https://devstreaming-cdn.apple.com/videos/streaming/examples/bipbop_4x3/bipbop_4x3_variant.m3u8"
    hlsC = "https://test-streams.mux.dev/pts_shift/master.m3u8"
    vod = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/"
    channels = [
        { id: "channel:demo-1", number: 1, name: "Leve Hits", group: "Música", url: hlsA, tvgId: "demo-1" },
        { id: "channel:demo-2", number: 2, name: "Natureza HD", group: "Documentários", url: hlsB, tvgId: "demo-2" },
        { id: "channel:demo-3", number: 3, name: "Cinema em Casa", group: "Filmes", url: hlsC, tvgId: "demo-3" },
        { id: "channel:demo-4", number: 4, name: "Notícias 24h", group: "Notícias", url: hlsA, tvgId: "demo-4" },
        { id: "channel:demo-5", number: 5, name: "Esporte Total", group: "Esportes", url: hlsB, tvgId: "demo-5" },
        { id: "channel:demo-6", number: 6, name: "Kids Club", group: "Infantil", url: hlsC, tvgId: "demo-6" }
    ]
    movies = [
        { id: "movie:demo-1", name: "Big Buck Bunny", year: 2008, group: "Filmes", url: vod + "BigBuckBunny.mp4" },
        { id: "movie:demo-2", name: "Elephants Dream", year: 2006, group: "Filmes", url: vod + "ElephantsDream.mp4" },
        { id: "movie:demo-3", name: "Sintel", year: 2010, group: "Filmes", url: vod + "Sintel.mp4" },
        { id: "movie:demo-4", name: "Tears of Steel", year: 2012, group: "Filmes", url: vod + "TearsOfSteel.mp4" }
    ]
    series = [
        {
            id: "serie:demo-1",
            name: "Aventuras na Estrada",
            group: "Séries",
            year: 2023,
            plot: "Uma dupla de amigos cruza o país registrando histórias, paisagens e encontros inesperados.",
            seasons: [
                {
                    number: 1,
                    episodes: [
                        { id: "ep:demo-1-1", title: "O começo da viagem", season: 1, episode: 1, url: vod + "ForBiggerEscapes.mp4" },
                        { id: "ep:demo-1-2", title: "Estrada de terra", season: 1, episode: 2, url: vod + "ForBiggerJoyrides.mp4" },
                        { id: "ep:demo-1-3", title: "Noite no acampamento", season: 1, episode: 3, url: vod + "BigBuckBunny.mp4" }
                    ]
                }
            ]
        },
        {
            id: "serie:demo-2",
            name: "Cozinha Sem Pressa",
            group: "Séries",
            year: 2024,
            plot: "Receitas simples para o dia a dia, explicadas passo a passo.",
            seasons: [
                {
                    number: 1,
                    episodes: [
                        { id: "ep:demo-2-1", title: "Café da manhã completo", season: 1, episode: 1, url: vod + "ForBiggerFun.mp4" },
                        { id: "ep:demo-2-2", title: "Almoço em 30 minutos", season: 1, episode: 2, url: vod + "ForBiggerBlazes.mp4" }
                    ]
                }
            ]
        }
    ]
    return finalizeCatalog(channels, movies, series)
end function

function demoEpg() as object
    now = CreateObject("roDateTime").AsSeconds()
    start = now - (now mod 1800)
    channels = {}
    byChannel = {}
    names = ["Leve Hits", "Natureza HD", "Cinema em Casa", "Notícias 24h", "Esporte Total", "Kids Club"]
    for i = 0 to names.Count() - 1
        key = "demo-" + Trim(Str(i + 1))
        channels[key] = names[i]
        list = []
        for slot = 0 to 9
            begin = start + slot * 1800
            list.push({
                channel: key,
                start: begin,
                stop: begin + 1800,
                title: names[i] + " — bloco " + Trim(Str(slot + 1)),
                description: "Programação de demonstração."
            })
        end for
        byChannel[key] = list
    end for
    return { channels: channels, byChannel: byChannel }
end function
