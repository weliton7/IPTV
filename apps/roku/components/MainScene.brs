' Tela principal do canal Roku — mesmo mapa da base web:
' onboarding, Home, Filmes, Séries, TV ao Vivo (EPG), Busca, Detalhe,
' Player (progresso, próximo episódio), Favoritos, Controle parental e Configurações.

sub init()
    m.brand = m.top.findNode("brand")
    m.status = m.top.findNode("status")
    m.nav = m.top.findNode("nav")
    m.contentTitle = m.top.findNode("contentTitle")
    m.contentHint = m.top.findNode("contentHint")
    m.searchBox = m.top.findNode("searchBox")
    m.list = m.top.findNode("list")
    m.loginGroup = m.top.findNode("loginGroup")
    m.activationGroup = m.top.findNode("activationGroup")
    m.activationTitle = m.top.findNode("activationTitle")
    m.activationHint = m.top.findNode("activationHint")
    m.activationCodeLabel = m.top.findNode("activationCodeLabel")
    m.activationCode = m.top.findNode("activationCode")
    m.activationActions = m.top.findNode("activationActions")
    m.serverBox = m.top.findNode("serverBox")
    m.userBox = m.top.findNode("userBox")
    m.passBox = m.top.findNode("passBox")
    m.urlBox = m.top.findNode("urlBox")
    m.loginActions = m.top.findNode("loginActions")
    m.loginError = m.top.findNode("loginError")
    m.pinGroup = m.top.findNode("pinGroup")
    m.pinHint = m.top.findNode("pinHint")
    m.pinBox = m.top.findNode("pinBox")
    m.player = m.top.findNode("player")
    m.playerInfo = m.top.findNode("playerInfo")
    m.playerTitle = m.top.findNode("playerTitle")
    m.playerSub = m.top.findNode("playerSub")
    m.playerOverlay = m.top.findNode("playerOverlay")
    m.overlayTitle = m.top.findNode("overlayTitle")
    m.overlayHint = m.top.findNode("overlayHint")
    m.overlayList = m.top.findNode("overlayList")
    m.overlayNext = m.top.findNode("overlayNext")
    m.toast = m.top.findNode("toast")

    m.nav.observeField("itemSelected", "onNavSelected")
    m.list.observeField("itemSelected", "onListItemSelected")
    m.loginActions.observeField("itemSelected", "onLoginAction")
    m.activationActions.observeField("itemSelected", "onActivationAction")
    m.searchBox.observeField("text", "onSearchText")
    m.pinBox.observeField("text", "onPinText")
    m.player.observeField("state", "onPlayerState")
    m.player.observeField("availableSubtitleTracks", "onSubtitleTracksChanged")
    m.player.observeField("availableAudioTracks", "onAudioTracksChanged")
    m.overlayList.observeField("itemSelected", "onOverlaySelected")

    m.timer = CreateObject("roSGNode", "Timer")
    m.timer.duration = 5
    m.timer.repeat = true
    m.timer.observeField("fire", "onTimer")
    m.top.appendChild(m.timer)

    m.nextTimer = CreateObject("roSGNode", "Timer")
    m.nextTimer.duration = 1
    m.nextTimer.repeat = true
    m.nextTimer.observeField("fire", "onNextTick")
    m.top.appendChild(m.nextTimer)

    m.retryTimer = CreateObject("roSGNode", "Timer")
    m.retryTimer.duration = 2
    m.retryTimer.repeat = false
    m.retryTimer.observeField("fire", "onRetryTimer")
    m.top.appendChild(m.retryTimer)

    m.toastTimer = CreateObject("roSGNode", "Timer")
    m.toastTimer.duration = 2.5
    m.toastTimer.repeat = false
    m.toastTimer.observeField("fire", "onToastTimer")
    m.top.appendChild(m.toastTimer)

    m.prefs = loadPrefs()
    m.pinHash = textOf(storageRead("pinHash", ""))
    m.parentalUnlocked = false
    m.catalog = invalid
    m.epg = invalid
    m.profile = invalid
    m.playback = invalid
    m.pendingPlay = invalid
    m.nextInfo = invalid
    m.nextSeconds = 0
    m.retryCount = 0
    m.overlayMode = ""
    m.menuOpen = false
    m.subChosen = "auto"
    m.audioChosen = ""
    m.detailKind = ""
    m.detailId = ""
    m.detailFrom = "home"
    m.movieGroup = ""
    m.seriesGroup = ""
    m.liveGroup = ""
    m.searchTerm = ""
    m.settingsSub = ""
    m.pinMode = ""
    m.pinBusy = false
    m.previousPinScreen = "home"
    m.saveOnSuccess = false
    m.pendingProfile = invalid
    m.actTask = invalid
    m.activationDeviceId = ""
    m.screen = "loading"

    m.nav.content = buildListContent([
        { title: "Início", navTab: "home" },
        { title: "Filmes", navTab: "movies" },
        { title: "Séries", navTab: "series" },
        { title: "TV ao Vivo", navTab: "live" },
        { title: "Buscar", navTab: "search" },
        { title: "Configurações", navTab: "settings" }
    ])

    startActivation()
end sub

' ---------- Infra de tela ----------

function buildListContent(items as object) as object
    content = CreateObject("roSGNode", "ContentNode")
    for each item in items
        child = content.createChild("ContentNode")
        child.title = textOf(item.title)
        fields = {
            iAct: textOf(item.act),
            iRef: textOf(item.ref),
            iKind: textOf(item.kind),
            iSeries: textOf(item.seriesId),
            iSeason: toNumber(item.season),
            iEpisode: toNumber(item.episode),
            iGroup: textOf(item.group),
            iTab: textOf(item.navTab)
        }
        child.addFields(fields)
    end for
    return content
end function

sub hideAll()
    m.nav.visible = false
    m.list.visible = false
    m.contentTitle.visible = false
    m.contentHint.visible = false
    m.searchBox.visible = false
    m.loginGroup.visible = false
    if m.activationGroup <> invalid then m.activationGroup.visible = false
    m.pinGroup.visible = false
    m.playerInfo.visible = false
    if m.playerOverlay <> invalid then m.playerOverlay.visible = false
end sub

sub showToast(message as string)
    m.toast.text = message
    m.toast.visible = true
    m.toastTimer.control = "start"
end sub

sub onToastTimer()
    m.toast.visible = false
end sub

sub focusContent()
    if m.screen = "search" and m.searchBox.visible then
        m.searchBox.setFocus(true)
    else if m.list.visible then
        m.list.setFocus(true)
    else
        m.nav.setFocus(true)
    end if
end sub

' ---------- Ativação pelo painel de gerenciamento ----------

sub startActivation()
    m.screen = "loading"
    hideAll()
    m.status.text = "Verificando a ativação deste aparelho…"
    if activationUrl() = "" or activationAnonKey() = "" then
        profile = storageRead("profile", invalid)
        if isAA(profile) then
            m.profile = profile
            startLoad(profile, false)
        else
            showLogin("")
        end if
        return
    end if
    deviceId = rokuDeviceId()
    m.activationDeviceId = deviceId
    if m.actTask <> invalid then m.actTask.unobserveField("result")
    task = CreateObject("roSGNode", "ActivationTask")
    task.observeField("result", "onActivationResult")
    task.deviceId = deviceId
    m.top.appendChild(task)
    task.control = "run"
    m.actTask = task
end sub

sub onActivationResult()
    result = invalid
    if m.actTask <> invalid then result = m.actTask.result
    if not isAA(result) then
        showActivation("error", "Não foi possível verificar a ativação. Tente novamente.")
        return
    end if
    status = textOf(result.status)
    if status = "active" then
        profile = result.profile
        if not isAA(profile) then
            showActivation("error", "O cadastro deste aparelho está incompleto. Avise o suporte.")
            return
        end if
        m.profile = profile
        storageWrite("profile", profile)
        startLoad(profile, false)
    else if status = "blocked" then
        showActivation("blocked", "")
    else
        showActivation("error", textOf(result.error))
    end if
end sub

sub showActivation(state as string, message as string)
    m.screen = "activation"
    hideAll()
    m.activationGroup.visible = true
    if state = "error" then
        m.activationTitle.text = "Não foi possível verificar a ativação"
        m.activationHint.text = message
    else
        m.activationTitle.text = "Dispositivo não ativado"
        m.activationHint.text = "Envie o código abaixo para o suporte liberar o seu acesso:"
    end if
    m.activationCodeLabel.visible = true
    m.activationCode.visible = true
    m.activationCode.text = m.activationDeviceId
    m.activationActions.visible = true
    m.activationActions.content = buildListContent([
        { title: "Atualizar / Tentar novamente", act: "activateRetry" },
        { title: "Ver demonstração", act: "activateDemo" }
    ])
    m.activationActions.setFocus(true)
end sub

sub onActivationAction()
    index = m.activationActions.itemSelected
    if index < 0 then return
    item = m.activationActions.content.getChild(index)
    if item = invalid then return
    action = textOf(item.iAct)
    if action = "activateRetry" then
        startActivation()
    else if action = "activateDemo" then
        profile = { id: "demo", name: "Demonstração", kind: "m3u", demo: true, createdAt: 0 }
        m.profile = invalid
        storageWrite("profile", profile)
        startLoad(profile, false)
    end if
end sub

' ---------- Login / Onboarding ----------

sub showLogin(message as string)
    m.screen = "login"
    hideAll()
    m.loginGroup.visible = true
    m.status.text = "Cadastre a sua lista M3U ou entre com a sua conta Xtream Codes."
    if textOf(m.serverBox.text) = "" then m.serverBox.text = primaryServer().url
    m.loginActions.content = buildListContent([
        { title: "Conectar", act: "login" },
        { title: "Entrar com link M3U", act: "m3u" },
        { title: "Ver demonstração", act: "demo" }
    ])
    m.loginError.text = message
    m.serverBox.setFocus(true)
end sub

sub onLoginAction()
    index = m.loginActions.itemSelected
    if index < 0 then return
    item = m.loginActions.content.getChild(index)
    action = textOf(item.iAct)
    m.loginError.text = ""

    if action = "demo" then
        profile = { id: "demo", name: "Demonstração", kind: "m3u", demo: true, createdAt: 0 }
        m.profile = invalid
        storageWrite("profile", profile)
        startLoad(profile, false)
        return
    end if

    if action = "login" then
        server = Trim(textOf(m.serverBox.text))
        user = Trim(textOf(m.userBox.text))
        pass = textOf(m.passBox.text)
        if server = "" or user = "" or pass = "" then
            m.loginError.text = "Preencha o servidor, o usuário e a senha."
            return
        end if
        profile = {
            id: "conta",
            name: "Minha conta",
            kind: "xtream",
            server: normalizeServer(server),
            username: user,
            password: pass,
            createdAt: 0
        }
        startLoad(profile, true)
        return
    end if

    if action = "m3u" then
        url = Trim(textOf(m.urlBox.text))
        if url = "" then
            m.loginError.text = "Digite o link da lista M3U no campo acima e toque em OK para editar."
            m.urlBox.setFocus(true)
            return
        end if
        profile = { id: "lista", name: "Minha lista", kind: "m3u", url: url, createdAt: 0 }
        startLoad(profile, true)
    end if
end sub

' ---------- Carregamento do catálogo ----------

sub startLoad(profile as object, saveProfile as boolean)
    m.screen = "loading"
    hideAll()
    m.status.text = "Carregando o catálogo…"
    m.pendingProfile = profile
    m.saveOnSuccess = saveProfile
    if m.loadTask <> invalid then m.loadTask.unobserveField("result")
    task = CreateObject("roSGNode", "CatalogTask")
    task.observeField("result", "onCatalogResult")
    task.profile = profile
    m.top.appendChild(task)
    task.control = "run"
    m.loadTask = task
end sub

sub onCatalogResult()
    result = m.loadTask.result
    if not isAA(result) then
        showLoadError("Não foi possível carregar o catálogo.")
        return
    end if
    if result.ok <> true then
        showLoadError(textOf(result.error))
        return
    end if
    m.catalog = result.catalog
    if isAA(result.epg) then m.epg = result.epg
    if m.saveOnSuccess then
        m.profile = m.pendingProfile
        storageWrite("profile", m.profile)
    end if
    m.status.text = "Lista ativa: " + textOf(m.profile.name)
    showHome()
end sub

sub showLoadError(message as string)
    if m.profile = invalid or m.saveOnSuccess then
        showLogin(message)
        return
    end if
    m.screen = "error"
    hideAll()
    m.status.text = message
    m.contentTitle.visible = true
    m.contentTitle.text = "Não foi possível carregar sua lista"
    m.contentHint.visible = true
    m.contentHint.text = message
    m.list.visible = true
    m.list.translation = [440, 380]
    m.list.content = buildListContent([
        { title: "Tentar novamente", act: "retry" },
        { title: "Trocar lista", act: "change" }
    ])
    m.list.setFocus(true)
end sub

' ---------- Busca de itens no catálogo ----------

function findMovieById(id as string) as dynamic
    if m.catalog = invalid then return invalid
    for each movie in m.catalog.movies
        if textOf(movie.id) = id then return movie
    end for
    return invalid
end function

function findSerieById(id as string) as dynamic
    if m.catalog = invalid then return invalid
    for each serie in m.catalog.series
        if textOf(serie.id) = id then return serie
    end for
    return invalid
end function

function findChannelById(id as string) as dynamic
    if m.catalog = invalid then return invalid
    for each channel in m.catalog.channels
        if textOf(channel.id) = id then return channel
    end for
    return invalid
end function

function findEpisodeById(serieId as string, episodeId as string) as dynamic
    serie = findSerieById(serieId)
    if serie = invalid then return invalid
    for each season in serie.seasons
        for each episode in season.episodes
            if textOf(episode.id) = episodeId then return { serie: serie, episode: episode }
        end for
    end for
    return invalid
end function

function continueList() as object
    out = []
    for each entry in loadHistory()
        if textOf(entry.kind) <> "channel" then
            if resumePosition(entry) > 0 then out.push(entry)
        end if
    end for
    return out
end function

function liveNowList() as object
    out = []
    seen = {}
    if m.catalog = invalid then return out
    for each entry in loadHistory()
        if textOf(entry.kind) = "channel" then
            channel = findChannelById(textOf(entry.refId))
            if channel <> invalid and seen[textOf(channel.id)] = invalid then
                seen[textOf(channel.id)] = true
                out.push(channel)
            end if
        end if
        if out.Count() >= 5 then exit for
    end for
    if out.Count() < 5 then
        for each favId in loadFavorites()
            channel = findChannelById(textOf(favId))
            if channel <> invalid and seen[textOf(channel.id)] = invalid then
                seen[textOf(channel.id)] = true
                out.push(channel)
            end if
            if out.Count() >= 5 then exit for
        end for
    end if
    if out.Count() < 5 then
        for each channel in m.catalog.channels
            if seen[textOf(channel.id)] = invalid then
                seen[textOf(channel.id)] = true
                out.push(channel)
            end if
            if out.Count() >= 5 then exit for
        end for
    end if
    return out
end function

function favoriteItems() as object
    out = []
    if m.catalog = invalid then return out
    for each favId in loadFavorites()
        id = textOf(favId)
        movie = findMovieById(id)
        if movie <> invalid then
            out.push({ title: "★ Filme · " + movie.name, act: "openMovie", ref: id })
        else
            serie = findSerieById(id)
            if serie <> invalid then out.push({ title: "★ Série · " + serie.name, act: "openSerie", ref: id })
        end if
        if out.Count() >= 8 then exit for
    end for
    return out
end function

function liveChannelTitle(channel as object) as string
    title = textOf(channel.number) + " · " + channel.name
    if m.epg <> invalid and isAA(m.epg.byChannel) then
        keys = []
        tvgId = textOf(channel.tvgId)
        if tvgId <> "" then keys.push(tvgId)
        keys.push(textOf(channel.id))
        for each key in keys
            list = m.epg.byChannel[key]
            if list <> invalid then
                now = currentProgramme(list)
                if now <> invalid then
                    title = title + " · Agora: " + now.title
                else
                    upcoming = nextProgramme(list)
                    if upcoming <> invalid then title = title + " · A seguir: " + upcoming.title
                end if
                exit for
            end if
        end for
    end if
    return title
end function

' ---------- Telas ----------

sub renderScreen(name as string)
    if name = "home" then
        showHome()
    else if name = "movies" then
        showMovies()
    else if name = "series" then
        showSeries()
    else if name = "live" then
        showLive()
    else if name = "search" then
        showSearch()
    else if name = "settings" then
        showSettings()
    else if name = "detail" then
        showDetail(m.detailKind, m.detailId, true)
    else
        showHome()
    end if
end sub

sub showHome()
    m.screen = "home"
    hideAll()
    m.nav.visible = true
    m.contentTitle.visible = true
    m.contentTitle.text = "Início"
    m.contentHint.visible = true
    m.contentHint.text = "TV ao vivo, filmes, séries e favoritos."
    m.list.visible = true
    m.list.translation = [440, 370]
    items = []
    for each entry in continueList()
        label = "▶ Continuar: " + textOf(entry.title) + " · " + formatClockSeconds(toNumber(entry.position))
        items.push({
            title: label,
            act: "resume",
            kind: textOf(entry.kind),
            ref: textOf(entry.refId),
            seriesId: textOf(entry.seriesId),
            season: toNumber(entry.season),
            episode: toNumber(entry.episode)
        })
        if items.Count() >= 5 then exit for
    end for
    for each channel in liveNowList()
        items.push({ title: "● " + liveChannelTitle(channel), act: "playChannel", ref: textOf(channel.id) })
    end for
    if m.catalog <> invalid then
        count = 0
        for each movie in m.catalog.movies
            items.push({ title: "Filme · " + movie.name, act: "openMovie", ref: textOf(movie.id) })
            count = count + 1
            if count >= 5 then exit for
        end for
        count = 0
        for each serie in m.catalog.series
            items.push({ title: "Série · " + serie.name, act: "openSerie", ref: textOf(serie.id) })
            count = count + 1
            if count >= 5 then exit for
        end for
    end if
    for each fav in favoriteItems()
        items.push(fav)
    end for
    if items.Count() = 0 then items.push({ title: "Cadastrar uma lista", act: "change" })
    m.list.content = buildListContent(items)
    m.list.setFocus(true)
end sub

sub showMovies()
    m.screen = "movies"
    m.movieGroup = ""
    renderMovies()
end sub

sub renderMovies()
    hideAll()
    m.nav.visible = true
    m.contentTitle.visible = true
    m.contentTitle.text = "Filmes"
    m.list.visible = true
    m.list.translation = [440, 320]
    items = []
    if m.catalog = invalid then
        m.list.content = buildListContent(items)
        m.list.setFocus(true)
        return
    end if
    if m.movieGroup = "" then
        m.contentHint.visible = true
        m.contentHint.text = "Escolha uma categoria."
        items.push({ title: "Todos os filmes (" + Trim(Str(m.catalog.movies.Count())) + ")", act: "movieCategory", ref: "" })
        for each group in m.catalog.groups.movies
            count = 0
            for each movie in m.catalog.movies
                if textOf(movie.group) = group then count = count + 1
            end for
            items.push({ title: group + " (" + Trim(Str(count)) + ")", act: "movieCategory", ref: group })
        end for
    else
        m.contentHint.visible = true
        m.contentHint.text = "Categoria: " + m.movieGroup
        items.push({ title: "◀ Voltar às categorias", act: "movieCategoryBack" })
        count = 0
        for each movie in m.catalog.movies
            if m.movieGroup = "__all__" or textOf(movie.group) = m.movieGroup then
                yearText = ""
                if toNumber(movie.year) > 0 then yearText = " (" + Trim(Str(toNumber(movie.year))) + ")"
                items.push({ title: movie.name + yearText, act: "openMovie", ref: textOf(movie.id) })
                count = count + 1
            end if
            if count >= 500 then exit for
        end for
    end if
    m.list.content = buildListContent(items)
    m.list.setFocus(true)
end sub

sub showSeries()
    m.screen = "series"
    m.seriesGroup = ""
    renderSeries()
end sub

sub renderSeries()
    hideAll()
    m.nav.visible = true
    m.contentTitle.visible = true
    m.contentTitle.text = "Séries"
    m.list.visible = true
    m.list.translation = [440, 320]
    items = []
    if m.catalog = invalid then
        m.list.content = buildListContent(items)
        m.list.setFocus(true)
        return
    end if
    if m.seriesGroup = "" then
        m.contentHint.visible = true
        m.contentHint.text = "Escolha uma categoria."
        items.push({ title: "Todas as séries (" + Trim(Str(m.catalog.series.Count())) + ")", act: "seriesCategory", ref: "" })
        for each group in m.catalog.groups.series
            count = 0
            for each serie in m.catalog.series
                if textOf(serie.group) = group then count = count + 1
            end for
            items.push({ title: group + " (" + Trim(Str(count)) + ")", act: "seriesCategory", ref: group })
        end for
    else
        m.contentHint.visible = true
        m.contentHint.text = "Categoria: " + m.seriesGroup
        items.push({ title: "◀ Voltar às categorias", act: "seriesCategoryBack" })
        count = 0
        for each serie in m.catalog.series
            if m.seriesGroup = "__all__" or textOf(serie.group) = m.seriesGroup then
                items.push({ title: serie.name, act: "openSerie", ref: textOf(serie.id) })
                count = count + 1
            end if
            if count >= 500 then exit for
        end for
    end if
    m.list.content = buildListContent(items)
    m.list.setFocus(true)
end sub

sub showLive()
    m.screen = "live"
    m.liveGroup = ""
    renderLive()
end sub

sub renderLive()
    hideAll()
    m.nav.visible = true
    m.contentTitle.visible = true
    m.contentTitle.text = "TV ao Vivo"
    m.list.visible = true
    m.list.translation = [440, 320]
    items = []
    if m.catalog = invalid then
        m.list.content = buildListContent(items)
        m.list.setFocus(true)
        return
    end if
    if m.liveGroup = "" then
        m.contentHint.visible = true
        m.contentHint.text = "Escolha um grupo de canais."
        items.push({ title: "Todos os canais (" + Trim(Str(m.catalog.channels.Count())) + ")", act: "liveGroup", ref: "" })
        for each group in m.catalog.groups.live
            count = 0
            for each channel in m.catalog.channels
                if textOf(channel.group) = group then count = count + 1
            end for
            items.push({ title: group + " (" + Trim(Str(count)) + ")", act: "liveGroup", ref: group })
        end for
    else
        m.contentHint.visible = true
        m.contentHint.text = "Pressione OK para assistir. Use Voltar para trocar de grupo."
        items.push({ title: "◀ Voltar aos grupos", act: "liveGroupBack" })
        count = 0
        for each channel in m.catalog.channels
            if m.liveGroup = "__all__" or textOf(channel.group) = m.liveGroup then
                items.push({ title: liveChannelTitle(channel), act: "playChannel", ref: textOf(channel.id) })
                count = count + 1
            end if
            if count >= 400 then exit for
        end for
    end if
    m.list.content = buildListContent(items)
    m.list.setFocus(true)
end sub

sub showSearch()
    m.screen = "search"
    hideAll()
    m.nav.visible = true
    m.contentTitle.visible = true
    m.contentTitle.text = "Buscar"
    m.contentHint.visible = true
    m.contentHint.text = "Foque o campo, toque em OK para digitar e escolha um resultado."
    m.searchBox.visible = true
    m.searchBox.text = m.searchTerm
    m.searchBox.translation = [440, 380]
    m.list.visible = true
    m.list.translation = [440, 470]
    renderSearch()
    m.searchBox.setFocus(true)
end sub

sub onSearchText()
    m.searchTerm = textOf(m.searchBox.text)
    if m.screen = "search" then renderSearch()
end sub

sub renderSearch()
    items = []
    term = Trim(m.searchTerm)
    if Len(term) < 2 then
        items.push({ title: "Digite pelo menos 2 letras para buscar." })
        m.list.content = buildListContent(items)
        return
    end if
    if m.catalog <> invalid then
        count = 0
        for each channel in m.catalog.channels
            if containsIgnoreCase(channel.name, term) then
                items.push({ title: "Canal · " + liveChannelTitle(channel), act: "playChannel", ref: textOf(channel.id) })
                count = count + 1
            end if
            if count >= 30 then exit for
        end for
        count = 0
        for each movie in m.catalog.movies
            if containsIgnoreCase(movie.name, term) then
                items.push({ title: "Filme · " + movie.name, act: "openMovie", ref: textOf(movie.id) })
                count = count + 1
            end if
            if count >= 30 then exit for
        end for
        count = 0
        for each serie in m.catalog.series
            if containsIgnoreCase(serie.name, term) then
                items.push({ title: "Série · " + serie.name, act: "openSerie", ref: textOf(serie.id) })
                count = count + 1
            end if
            if count >= 30 then exit for
        end for
    end if
    if items.Count() = 0 then items.push({ title: "Nenhum resultado. Tente outro nome." })
    m.list.content = buildListContent(items)
end sub

sub showDetail(kind as string, id as string, reloading as boolean)
    if not reloading then m.detailFrom = m.screen
    m.detailKind = kind
    m.detailId = id
    m.screen = "detail"
    hideAll()
    m.list.visible = true
    m.list.translation = [440, 320]
    m.status.visible = true
    items = []

    if kind = "movie" then
        movie = findMovieById(id)
        if movie = invalid then
            items.push({ title: "◀ Voltar", act: "detailBack" })
            m.list.content = buildListContent(items)
            m.list.setFocus(true)
            return
        end if
        m.contentTitle.visible = true
        m.contentTitle.text = movie.name
        m.contentHint.visible = true
        plot = textOf(movie.plot)
        if plot = "" then plot = "Filme · " + textOf(movie.group)
        m.contentHint.text = plot
        resume = historyEntry("movie", id)
        startAt = resumePosition(resume)
        watchLabel = "▶ Assistir"
        if startAt > 0 then watchLabel = "▶ Continuar de " + formatClockSeconds(startAt)
        items.push({ title: watchLabel, act: "playMovie", ref: id })
        favLabel = "☆ Adicionar à minha lista"
        if isFavorite(id) then favLabel = "★ Na minha lista"
        items.push({ title: favLabel, act: "toggleFavorite", ref: id })
        items.push({ title: "◀ Voltar", act: "detailBack" })
    else
        serie = findSerieById(id)
        if serie = invalid then
            items.push({ title: "◀ Voltar", act: "detailBack" })
            m.list.content = buildListContent(items)
            m.list.setFocus(true)
            return
        end if
        m.status.text = "Carregando episódios…"
        if m.profile <> invalid and textOf(m.profile.kind) = "xtream" and serie.seasons.Count() = 0 then
            serie = loadSeriesEpisodes(m.profile, serie)
        end if
        m.status.text = "Lista ativa: " + textOf(m.profile.name)
        m.contentTitle.visible = true
        m.contentTitle.text = serie.name
        m.contentHint.visible = true
        plot = textOf(serie.plot)
        if plot = "" then plot = "Série · " + textOf(serie.group)
        m.contentHint.text = plot
        favLabel = "☆ Adicionar à minha lista"
        if isFavorite(id) then favLabel = "★ Na minha lista"
        items.push({ title: favLabel, act: "toggleFavorite", ref: id })
        episodeCount = 0
        for each season in serie.seasons
            for each episode in season.episodes
                epTitle = "T" + Trim(Str(toNumber(episode.season))) + " E" + Trim(Str(toNumber(episode.episode))) + " · " + textOf(episode.title)
                items.push({
                    title: epTitle,
                    act: "playEpisode",
                    ref: textOf(episode.id),
                    seriesId: id,
                    season: toNumber(episode.season),
                    episode: toNumber(episode.episode)
                })
                episodeCount = episodeCount + 1
            end for
        end for
        if episodeCount = 0 then items.push({ title: "Sem episódios disponíveis." })
        items.push({ title: "◀ Voltar", act: "detailBack" })
    end if
    m.list.content = buildListContent(items)
    m.list.setFocus(true)
end sub

sub showSettings()
    m.screen = "settings"
    m.settingsSub = ""
    renderSettings()
end sub

function qualityLabel(value as string) as string
    if value = "high" then return "Alta (1080p+)"
    if value = "medium" then return "Média (720p)"
    if value = "low" then return "Baixa (economia de dados)"
    return "Automática"
end function

function onOff(value as dynamic) as string
    if value = true then return "Ligado"
    return "Desligado"
end function

sub renderSettings()
    hideAll()
    m.nav.visible = true
    m.contentTitle.visible = true
    m.contentTitle.text = "Configurações"
    m.contentHint.visible = false
    m.list.visible = true
    m.list.translation = [440, 280]
    items = []
    if m.settingsSub = "groups" then
        m.contentTitle.text = "Categorias bloqueadas"
        m.contentHint.visible = true
        m.contentHint.text = "Categorias marcadas pedem PIN ao abrir canal, filme ou série. Selecione para marcar ou desmarcar."
        allGroups = {}
        if m.catalog <> invalid then
            for each g in m.catalog.groups.live
                allGroups[g] = true
            end for
            for each g in m.catalog.groups.movies
                allGroups[g] = true
            end for
            for each g in m.catalog.groups.series
                allGroups[g] = true
            end for
        end if
        keys = allGroups.Keys()
        keys.Sort()
        items.push({ title: "◀ Voltar", act: "settingsBack" })
        for each group in keys
            prefix = ""
            if isGroupBlocked(group) then prefix = "✓ "
            items.push({ title: prefix + group, act: "toggleGroup", ref: group })
        end for
        m.list.content = buildListContent(items)
        m.list.setFocus(true)
        return
    end if
    if m.settingsSub = "about" then
        m.contentTitle.text = "Sobre o aplicativo"
        m.contentHint.visible = true
        m.contentHint.text = "O LeveIPTV não hospeda conteúdo. Você é responsável pela lista cadastrada. Credenciais e dados ficam só no aparelho; sem anúncios e sem rastreadores. Provedores HTTP trafegam sem criptografia."
        items.push({ title: "◀ Voltar", act: "settingsBack" })
        m.list.content = buildListContent(items)
        m.list.setFocus(true)
        return
    end if

    items.push({ title: "Trocar lista", act: "change" })
    items.push({ title: "Remover lista deste aparelho", act: "remove" })
    items.push({ title: "Qualidade padrão: " + qualityLabel(textOf(m.prefs.quality)), act: "cycleQuality" })
    items.push({ title: "Legendas: " + onOff(m.prefs.subtitles), act: "toggleSubtitles" })
    items.push({ title: "Reproduzir próximo episódio: " + onOff(m.prefs.autoplayNext), act: "toggleAutoplay" })
    items.push({ title: "Controle parental: " + onOff(m.prefs.parentalEnabled), act: "toggleParental" })
    pinLabel = "Definir PIN"
    if m.pinHash <> "" then pinLabel = "Alterar PIN"
    items.push({ title: pinLabel, act: "setPin" })
    items.push({ title: "Categorias bloqueadas (" + Trim(Str(m.prefs.blockedGroups.Count())) + ")", act: "openGroups" })
    items.push({ title: "Sobre o aplicativo", act: "openAbout" })
    m.list.content = buildListContent(items)
    m.list.setFocus(true)
end sub

function isGroupBlocked(group as string) as boolean
    for each item in m.prefs.blockedGroups
        if LCase(textOf(item)) = LCase(group) then return true
    end for
    return false
end function

' ---------- Ações da lista ----------

sub onListItemSelected()
    index = m.list.itemSelected
    if index < 0 then return
    item = m.list.content.getChild(index)
    if item = invalid then return
    action = textOf(item.iAct)
    if action = "" then return

    if action = "retry" then
        startLoad(m.profile, false)
    else if action = "change" then
        storageDelete("profile")
        m.profile = invalid
        storageDelete("history")
        showLogin("")
    else if action = "remove" then
        storageDelete("profile")
        m.profile = invalid
        storageDelete("history")
        storageDelete("favorites")
        m.catalog = invalid
        m.epg = invalid
        showLogin("Lista removida. Cadastre outra quando quiser.")
    else if action = "playChannel" then
        requestPlayChannel(textOf(item.iRef))
    else if action = "openMovie" then
        showDetail("movie", textOf(item.iRef), false)
    else if action = "openSerie" then
        showDetail("serie", textOf(item.iRef), false)
    else if action = "detailBack" then
        renderScreen(m.detailFrom)
    else if action = "playMovie" then
        requestPlayMovie(textOf(item.iRef))
    else if action = "playEpisode" then
        requestPlayEpisode(textOf(item.iSeries), textOf(item.iRef))
    else if action = "resume" then
        kind = textOf(item.iKind)
        if kind = "movie" then
            requestPlayMovie(textOf(item.iRef))
        else if kind = "episode" then
            requestPlayEpisode(textOf(item.iSeries), textOf(item.iRef))
        end if
    else if action = "toggleFavorite" then
        added = toggleFavorite(textOf(item.iRef))
        if added then
            showToast("Adicionado à minha lista")
        else
            showToast("Removido da minha lista")
        end if
        showDetail(m.detailKind, m.detailId, true)
    else if action = "movieCategory" then
        m.movieGroup = textOf(item.iRef)
        if m.movieGroup = "" then m.movieGroup = "__all__"
        renderMovies()
    else if action = "movieCategoryBack" then
        m.movieGroup = ""
        renderMovies()
    else if action = "seriesCategory" then
        m.seriesGroup = textOf(item.iRef)
        if m.seriesGroup = "" then m.seriesGroup = "__all__"
        renderSeries()
    else if action = "seriesCategoryBack" then
        m.seriesGroup = ""
        renderSeries()
    else if action = "liveGroup" then
        m.liveGroup = textOf(item.iRef)
        if m.liveGroup = "" then m.liveGroup = "__all__"
        renderLive()
    else if action = "liveGroupBack" then
        m.liveGroup = ""
        renderLive()
    else if action = "cycleQuality" then
        q = textOf(m.prefs.quality)
        if q = "auto" then
            m.prefs.quality = "high"
        else if q = "high" then
            m.prefs.quality = "medium"
        else if q = "medium" then
            m.prefs.quality = "low"
        else
            m.prefs.quality = "auto"
        end if
        savePrefs(m.prefs)
        renderSettings()
    else if action = "toggleSubtitles" then
        m.prefs.subtitles = not (m.prefs.subtitles = true)
        savePrefs(m.prefs)
        renderSettings()
    else if action = "toggleAutoplay" then
        m.prefs.autoplayNext = not (m.prefs.autoplayNext = true)
        savePrefs(m.prefs)
        renderSettings()
    else if action = "toggleParental" then
        toggleParental()
    else if action = "setPin" then
        if m.pinHash <> "" then
            showPinGroup("Digite o PIN atual para alterar.", "verifyForSet")
        else
            showPinGroup("Escolha um PIN de 4 dígitos. Ele será guardado com hash no aparelho.", "set")
        end if
    else if action = "openGroups" then
        m.settingsSub = "groups"
        renderSettings()
    else if action = "openAbout" then
        m.settingsSub = "about"
        renderSettings()
    else if action = "settingsBack" then
        m.settingsSub = ""
        renderSettings()
    else if action = "toggleGroup" then
        group = textOf(item.iRef)
        out = []
        found = false
        for each existing in m.prefs.blockedGroups
            if LCase(textOf(existing)) = LCase(group) then
                found = true
            else
                out.push(existing)
            end if
        end for
        if not found then out.push(group)
        m.prefs.blockedGroups = out
        savePrefs(m.prefs)
        renderSettings()
    end if
end sub

sub onNavSelected()
    index = m.nav.itemSelected
    if index < 0 then return
    item = m.nav.content.getChild(index)
    if item = invalid then return
    navTab = textOf(item.iTab)
    m.settingsSub = ""
    if navTab = "home" then
        showHome()
    else if navTab = "movies" then
        showMovies()
    else if navTab = "series" then
        showSeries()
    else if navTab = "live" then
        showLive()
    else if navTab = "search" then
        showSearch()
    else if navTab = "settings" then
        showSettings()
    end if
end sub

' ---------- Controle parental ----------

sub toggleParental()
    if m.prefs.parentalEnabled <> true then
        if m.pinHash = "" then
            showPinGroup("Escolha um PIN de 4 dígitos. Ele será guardado com hash no aparelho.", "set")
            return
        end if
        m.prefs.parentalEnabled = true
        savePrefs(m.prefs)
        showToast("Controle parental ligado")
        renderSettings()
        return
    end if
    showPinGroup("Digite o PIN atual para desligar o controle parental.", "disableParental")
end sub

function needsPin(group as string) as boolean
    if m.prefs.parentalEnabled <> true then return false
    if m.parentalUnlocked = true then return false
    if m.pinHash = "" then return true
    return isGroupBlocked(group)
end function

sub showPinGroup(hint as string, mode as string)
    if m.screen <> "pin" then m.previousPinScreen = m.screen
    m.pinMode = mode
    m.screen = "pin"
    hideAll()
    m.status.visible = false
    m.pinGroup.visible = true
    m.pinHint.text = hint
    m.pinBusy = true
    m.pinBox.text = ""
    m.pinBusy = false
    m.pinBox.setFocus(true)
end sub

sub cancelPin()
    m.pinGroup.visible = false
    m.status.visible = true
    m.pendingPlay = invalid
    if m.previousPinScreen = "settings" then
        m.screen = "settings"
        renderSettings()
    else
        m.screen = m.previousPinScreen
        renderScreen(m.previousPinScreen)
    end if
end sub

sub onPinText()
    if m.pinBusy then return
    value = Trim(textOf(m.pinBox.text))
    if Len(value) < 4 then return
    m.pinBusy = true
    m.pinBox.text = ""

    if m.pinMode = "set" then
        if Len(value) <> 4 then
            m.pinBusy = false
            return
        end if
        hash = hashPin(value)
        storageWrite("pinHash", hash)
        m.pinHash = hash
        m.parentalUnlocked = true
        m.prefs.parentalEnabled = true
        savePrefs(m.prefs)
        m.pinGroup.visible = false
        m.status.visible = true
        m.screen = "settings"
        renderSettings()
        showToast("PIN salvo.")
        m.pinBusy = false
        return
    end if

    if not verifyPin(value) then
        m.pinHint.text = "PIN incorreto. Tente novamente."
        m.pinBusy = false
        return
    end if
    m.parentalUnlocked = true

    if m.pinMode = "verifyForSet" then
        m.pinMode = "set"
        m.pinHint.text = "Escolha um PIN novo de 4 dígitos."
        m.pinBusy = false
        return
    end if

    if m.pinMode = "disableParental" then
        m.prefs.parentalEnabled = false
        savePrefs(m.prefs)
        m.pinGroup.visible = false
        m.status.visible = true
        m.screen = "settings"
        renderSettings()
        showToast("Controle parental desligado.")
        m.pinBusy = false
        return
    end if

    if m.pinMode = "play" and m.pendingPlay <> invalid then
        info = m.pendingPlay
        m.pendingPlay = invalid
        m.pinGroup.visible = false
        m.status.visible = true
        m.screen = m.previousPinScreen
        doPlay(info)
        m.pinBusy = false
        return
    end if
    m.pinBusy = false
end sub

' ---------- Reprodução ----------

function isTsUnsupported(url as string) as boolean
    u = LCase(url)
    if Instr(1, u, ".m3u8") > 0 then return false
    if Instr(1, u, ".ts") > 0 then return true
    return false
end function

sub requestPlayChannel(channelId as string)
    channel = findChannelById(channelId)
    if channel = invalid then return
    requestPlay({
        url: textOf(channel.url),
        title: channel.name,
        subtitle: textOf(channel.group),
        kind: "channel",
        refId: textOf(channel.id),
        live: true,
        group: textOf(channel.group)
    })
end sub

' Posição de retomada: ignora o início (<=10 s) e o fim (>=95% ou perto do fim); volta 2 s.
function resumePosition(entry as dynamic) as integer
    if entry = invalid then return 0
    curPos = toNumber(entry.position)
    dur = toNumber(entry.duration)
    if curPos <= 10 then return 0
    if dur > 0 and curPos >= dur * 0.95 then return 0
    targetPos = curPos - 2
    if targetPos < 1 then targetPos = 1
    if dur > 0 and targetPos > dur - 5 then return 0
    return targetPos
end function

sub requestPlayMovie(movieId as string)
    movie = findMovieById(movieId)
    if movie = invalid then return
    info = {
        url: textOf(movie.url),
        title: movie.name,
        subtitle: textOf(movie.group),
        kind: "movie",
        refId: textOf(movie.id),
        live: false,
        group: textOf(movie.group),
        startAt: 0
    }
    startAt = resumePosition(historyEntry("movie", textOf(movie.id)))
    if startAt > 0 then info.startAt = startAt
    requestPlay(info)
end sub

sub requestPlayEpisode(serieId as string, episodeId as string)
    found = findEpisodeById(serieId, episodeId)
    if found = invalid then return
    serie = found.serie
    episode = found.episode
    info = {
        url: textOf(episode.url),
        title: textOf(episode.title),
        subtitle: serie.name + " · T" + Trim(Str(toNumber(episode.season))) + " E" + Trim(Str(toNumber(episode.episode))),
        kind: "episode",
        refId: textOf(episode.id),
        seriesId: textOf(serie.id),
        season: toNumber(episode.season),
        episode: toNumber(episode.episode),
        live: false,
        group: textOf(serie.group),
        startAt: 0
    }
    startAt = resumePosition(historyEntry("episode", textOf(episode.id)))
    if startAt > 0 then info.startAt = startAt
    requestPlay(info)
end sub

sub requestPlay(info as object)
    if m.screen <> "pin" then m.previousScreen = m.screen
    if isTsUnsupported(textOf(info.url)) then
        showToast("Este canal usa MPEG-TS, que o player Roku não reproduz. Use um canal HLS (.m3u8).")
        return
    end if
    if needsPin(textOf(info.group)) then
        m.pendingPlay = info
        showPinGroup("Digite o PIN para liberar este conteúdo.", "play")
        return
    end if
    doPlay(info)
end sub

function buildPlaybackContent(info as object) as object
    content = CreateObject("roSGNode", "ContentNode")
    content.url = textOf(info.url)
    content.title = textOf(info.title)
    if Instr(1, LCase(textOf(info.url)), ".m3u8") > 0 then
        content.streamFormat = "hls"
    else
        content.streamFormat = "mp4"
    end if
    return content
end function

sub applyVideoQuality()
    q = textOf(m.prefs.quality)
    if q = "low" then
        m.player.maxVideoDecodeResolution = [854, 480]
    else if q = "medium" then
        m.player.maxVideoDecodeResolution = [1280, 720]
    else
        m.player.maxVideoDecodeResolution = [1920, 1080]
    end if
end sub

sub applyPlayerPreferences()
    if m.prefs.subtitles = true then
        m.player.globalCaptionMode = "On"
    else
        m.player.globalCaptionMode = "Off"
    end if
    applyVideoQuality()
end sub

sub resetPlayerState()
    m.nextInfo = invalid
    m.nextSeconds = 0
    m.menuOpen = false
    m.overlayMode = ""
    m.retryCount = 0
    m.subChosen = "auto"
    m.audioChosen = ""
    m.timer.control = "stop"
    m.nextTimer.control = "stop"
    m.retryTimer.control = "stop"
    hidePlayerOverlay()
end sub

sub hidePlayerOverlay()
    m.playerOverlay.visible = false
    m.overlayList.visible = false
    m.overlayList.content = invalid
    m.overlayTitle.text = ""
    m.overlayHint.text = ""
    m.overlayNext.visible = false
    m.overlayNext.text = ""
end sub

sub doPlay(info as object)
    if m.screen <> "pin" then m.previousScreen = m.screen
    resetPlayerState()
    m.screen = "player"
    hideAll()
    m.status.visible = false
    m.playerInfo.visible = true
    m.playerTitle.text = textOf(info.title)
    m.playerSub.text = textOf(info.subtitle)
    m.playback = info
    applyPlayerPreferences()
    m.player.content = buildPlaybackContent(info)
    startAt = toNumber(info.startAt)
    if info.live <> true and startAt > 1 then m.player.seek = startAt
    m.player.visible = true
    m.player.control = "play"
    m.player.setFocus(true)
    m.toast.visible = false
    if info.live = true then saveHistory(info, 0, 0)
    m.timer.control = "start"
end sub

sub closePlayer()
    if m.playback <> invalid then
        if m.playback.live <> true then saveProgressNow()
    end if
    resetPlayerState()
    m.player.control = "stop"
    m.player.visible = false
    m.player.content = invalid
    m.playback = invalid
    m.playerInfo.visible = false
    m.status.visible = true
    if m.previousScreen = "" then m.previousScreen = "home"
    m.screen = m.previousScreen
    renderScreen(m.previousScreen)
end sub

sub saveProgressNow()
    if m.playback = invalid then return
    if m.playback.live = true then return
    currentPos = m.player.position
    if currentPos > 1 then saveHistory(m.playback, currentPos, m.player.duration)
end sub

sub onTimer()
    if m.screen <> "player" or m.playback = invalid then return
    if m.overlayMode = "next" or m.overlayMode = "reconnecting" then return
    saveProgressNow()
end sub

function nextEpisodeInfo(info as object) as dynamic
    if textOf(info.kind) <> "episode" then return invalid
    serie = findSerieById(textOf(info.seriesId))
    if serie = invalid then return invalid
    found = false
    for each season in serie.seasons
        for each episode in season.episodes
            if found then
                return {
                    url: textOf(episode.url),
                    title: textOf(episode.title),
                    subtitle: serie.name + " · T" + Trim(Str(toNumber(episode.season))) + " E" + Trim(Str(toNumber(episode.episode))),
                    kind: "episode",
                    refId: textOf(episode.id),
                    seriesId: textOf(serie.id),
                    season: toNumber(episode.season),
                    episode: toNumber(episode.episode),
                    live: false,
                    group: textOf(serie.group),
                    startAt: 0
                }
            end if
            if textOf(episode.id) = textOf(info.refId) then found = true
        end for
    end for
    return invalid
end function

sub onPlayerState()
    if (m.screen <> "player" and m.screen <> "playerError") or m.playback = invalid then return
    state = m.player.state
    if state = "playing" or state = "buffering" then
        if m.overlayMode = "reconnecting" then
            m.overlayMode = ""
            hidePlayerOverlay()
        end if
        return
    end if
    if state = "finished" then
        handleFinished()
    else if state = "error" then
        handlePlaybackError()
    end if
end sub

' ---------- Fim de vídeo: contagem "A seguir" ----------

sub handleFinished()
    if m.overlayMode = "next" or m.overlayMode = "error" or m.overlayMode = "menu" then return
    saveProgressNow()
    m.timer.control = "stop"
    if m.prefs.autoplayNext = true then
        nextInfo = nextEpisodeInfo(m.playback)
        if nextInfo <> invalid then
            m.nextInfo = nextInfo
            m.nextSeconds = 10
            showNextOverlay()
            m.nextTimer.control = "start"
            return
        end if
    end if
    closePlayer()
end sub

sub nextOverlayText() as string
    return "Assistindo em " + Trim(Str(m.nextSeconds)) + "s · OK: assistir agora · Voltar: cancelar"
end sub

sub showNextOverlay()
    if m.nextInfo = invalid then return
    m.overlayMode = "next"
    m.playerOverlay.visible = true
    m.overlayTitle.text = "A seguir"
    m.overlayHint.text = textOf(m.nextInfo.title) + " · " + textOf(m.nextInfo.subtitle)
    m.overlayList.visible = false
    m.overlayList.content = invalid
    m.overlayNext.visible = true
    m.overlayNext.text = nextOverlayText()
end sub

sub onNextTick()
    if m.screen <> "player" or m.overlayMode <> "next" or m.nextInfo = invalid then return
    m.nextSeconds = m.nextSeconds - 1
    if m.nextSeconds <= 0 then
        playNextNow()
    else
        m.overlayNext.text = nextOverlayText()
    end if
end sub

sub playNextNow()
    info = m.nextInfo
    m.nextTimer.control = "stop"
    m.nextInfo = invalid
    if info = invalid then return
    doPlay(info)
end sub

' ---------- Erro: reconexão e tela de erro ----------

sub handlePlaybackError()
    if m.screen = "playerError" then return
    m.timer.control = "stop"
    m.nextTimer.control = "stop"
    m.nextInfo = invalid
    m.menuOpen = false
    if m.retryCount < 3 then
        m.retryCount = m.retryCount + 1
        m.overlayMode = "reconnecting"
        m.playerOverlay.visible = true
        m.overlayTitle.text = "Reconectando…"
        m.overlayHint.text = "Conexão perdida. Tentativa " + Trim(Str(m.retryCount)) + " de 3."
        m.overlayList.visible = false
        m.overlayList.content = invalid
        m.overlayNext.visible = false
        m.overlayNext.text = ""
        m.retryTimer.duration = 2
        m.retryTimer.control = "start"
    else
        showPlaybackErrorScreen()
    end if
end sub

sub onRetryTimer()
    if m.screen <> "player" or m.playback = invalid or m.overlayMode <> "reconnecting" then return
    retryPlayback()
end sub

sub retryPlayback()
    if m.playback = invalid then return
    resumeAtPos = 0
    if m.playback.live <> true then resumeAtPos = m.player.position
    m.player.control = "stop"
    m.player.content = buildPlaybackContent(m.playback)
    applyPlayerPreferences()
    if resumeAtPos > 1 then m.player.seek = resumeAtPos
    m.player.control = "play"
    m.timer.control = "start"
end sub

sub showPlaybackErrorScreen()
    m.overlayMode = "error"
    m.menuOpen = false
    m.screen = "playerError"
    m.player.control = "stop"
    m.playerInfo.visible = false
    m.playerOverlay.visible = true
    m.overlayTitle.text = "Não foi possível reproduzir"
    hint = "Verifique a conexão e tente novamente."
    code = m.player.errorCode
    if code <> 0 then hint = hint + " Código " + Trim(Str(code)) + "."
    m.overlayHint.text = hint
    m.overlayNext.visible = false
    m.overlayNext.text = ""
    m.overlayList.visible = true
    m.overlayList.content = buildListContent([
        { title: "Tentar novamente", act: "retryPlay" },
        { title: "Voltar", act: "exitPlayer" }
    ])
    m.overlayList.setFocus(true)
end sub

sub retryNow()
    m.screen = "player"
    m.playerInfo.visible = true
    m.menuOpen = false
    m.retryCount = 0
    m.overlayMode = "reconnecting"
    m.playerOverlay.visible = true
    m.overlayTitle.text = "Reconectando…"
    m.overlayHint.text = "Tentando abrir o vídeo novamente."
    m.overlayList.visible = false
    m.overlayList.content = invalid
    m.overlayNext.visible = false
    m.overlayNext.text = ""
    m.player.setFocus(true)
    m.retryTimer.duration = 1
    m.retryTimer.control = "start"
end sub

' ---------- Menu do player: áudio, legendas e qualidade ----------

function languageLabel(code as string, fallback as string) as string
    c = LCase(Trim(code))
    if c = "pt" or c = "por" then return "Português"
    if c = "en" or c = "eng" then return "Inglês"
    if c = "es" or c = "spa" then return "Espanhol"
    f = Trim(fallback)
    if f <> "" then return f
    if c <> "" then return UCase(c)
    return "Padrão"
end function

function currentAudioLabel() as string
    tracks = m.player.availableAudioTracks
    if not isArray(tracks) then return "Padrão (o Roku escolhe)"
    if tracks.Count() = 0 then return "Padrão (o Roku escolhe)"
    selected = textOf(m.audioChosen)
    if selected = "" then selected = textOf(m.player.currentAudioTrack)
    for each track in tracks
        if textOf(track.Track) = selected then return languageLabel(textOf(track.Language), textOf(track.Name))
    end for
    return "Padrão (o Roku escolhe)"
end function

function currentSubtitleLabel() as string
    if m.prefs.subtitles <> true or textOf(m.subChosen) = "off" then return "Desligadas"
    tracks = m.player.availableSubtitleTracks
    if not isArray(tracks) then return "Automática"
    wanted = textOf(m.subChosen)
    if wanted = "" or wanted = "auto" then wanted = textOf(m.player.currentSubtitleTrack)
    for each track in tracks
        if textOf(track.TrackName) = wanted then return "Ligadas (" + languageLabel(textOf(track.Language), textOf(track.Description)) + ")"
    end for
    if tracks.Count() > 0 then return "Ligadas (" + languageLabel(textOf(tracks[0].Language), textOf(tracks[0].Description)) + ")"
    return "Desligadas"
end function

sub applySubtitlePreference()
    tracks = m.player.availableSubtitleTracks
    if not isArray(tracks) then return
    if m.prefs.subtitles <> true or textOf(m.subChosen) = "off" then
        m.player.globalCaptionMode = "Off"
        m.player.subtitleTrack = ""
        return
    end if
    if tracks.Count() = 0 then return
    chosen = ""
    wanted = textOf(m.subChosen)
    if wanted <> "" and wanted <> "auto" then
        for each track in tracks
            if textOf(track.TrackName) = wanted then chosen = wanted
        end for
    end if
    if chosen = "" then
        for each track in tracks
            lang = LCase(textOf(track.Language))
            if chosen = "" and (lang = "pt" or lang = "por") then chosen = textOf(track.TrackName)
        end for
    end if
    if chosen = "" then chosen = textOf(tracks[0].TrackName)
    if chosen <> "" then
        m.player.globalCaptionMode = "On"
        m.player.subtitleTrack = chosen
    end if
end sub

sub onSubtitleTracksChanged()
    if m.screen <> "player" and m.screen <> "playerError" then return
    if m.playback = invalid then return
    applySubtitlePreference()
    if m.menuOpen then renderPlayerMenu()
end sub

sub onAudioTracksChanged()
    if m.menuOpen then renderPlayerMenu()
end sub

sub openPlayerMenu()
    if m.playback = invalid then return
    m.menuOpen = true
    m.overlayMode = "menu"
    m.playerOverlay.visible = true
    m.overlayTitle.text = "Áudio, legendas e qualidade"
    m.overlayHint.text = "OK alterna a opção. Voltar fecha o menu. A qualidade nova vale ao reabrir o vídeo."
    m.overlayNext.visible = false
    m.overlayNext.text = ""
    m.overlayList.visible = true
    renderPlayerMenu()
end sub

sub closePlayerMenu()
    m.menuOpen = false
    m.overlayMode = ""
    hidePlayerOverlay()
    if m.screen = "player" then m.player.setFocus(true)
end sub

sub renderPlayerMenu()
    items = []
    items.push({ title: "Áudio: " + currentAudioLabel(), act: "menuAudio" })
    items.push({ title: "Legendas: " + currentSubtitleLabel(), act: "menuSubs" })
    items.push({ title: "Qualidade do vídeo: " + qualityLabel(textOf(m.prefs.quality)), act: "menuQuality" })
    items.push({ title: "Voltar ao vídeo", act: "menuClose" })
    m.overlayList.content = buildListContent(items)
    m.overlayList.setFocus(true)
end sub

sub cycleAudioTrack()
    tracks = m.player.availableAudioTracks
    if not isArray(tracks) or tracks.Count() = 0 then
        m.overlayNext.visible = true
        m.overlayNext.text = "O áudio ainda está carregando. Tente novamente em instantes."
        return
    end if
    if tracks.Count() = 1 then
        m.overlayNext.visible = true
        m.overlayNext.text = "Este vídeo tem uma só faixa de áudio."
        return
    end if
    current = textOf(m.audioChosen)
    if current = "" then current = textOf(m.player.currentAudioTrack)
    idx = -1
    for i = 0 to tracks.Count() - 1
        if textOf(tracks[i].Track) = current then idx = i
    end for
    nextIdx = (idx + 1) MOD tracks.Count()
    m.audioChosen = textOf(tracks[nextIdx].Track)
    m.player.audioTrack = textOf(tracks[nextIdx].Track)
    m.overlayNext.visible = false
    m.overlayNext.text = ""
    renderPlayerMenu()
end sub

sub cycleSubtitleTrack()
    tracks = m.player.availableSubtitleTracks
    if not isArray(tracks) or tracks.Count() = 0 then
        m.overlayNext.visible = true
        m.overlayNext.text = "Este vídeo não tem faixas de legenda disponíveis."
        return
    end if
    total = tracks.Count() + 1
    idx = 0
    wanted = textOf(m.subChosen)
    if wanted <> "off" and wanted <> "auto" and wanted <> "" then
        for i = 0 to tracks.Count() - 1
            if textOf(tracks[i].TrackName) = wanted then idx = i + 1
        end for
    else if wanted = "auto" and m.prefs.subtitles = true then
        current = textOf(m.player.currentSubtitleTrack)
        for i = 0 to tracks.Count() - 1
            if textOf(tracks[i].TrackName) = current then idx = i + 1
        end for
    end if
    nextIdx = (idx + 1) MOD total
    m.overlayNext.visible = false
    m.overlayNext.text = ""
    if nextIdx = 0 then
        m.subChosen = "off"
        m.player.globalCaptionMode = "Off"
        m.player.subtitleTrack = ""
    else
        m.subChosen = textOf(tracks[nextIdx - 1].TrackName)
        m.player.globalCaptionMode = "On"
        m.player.subtitleTrack = textOf(m.subChosen)
    end if
    renderPlayerMenu()
end sub

sub cycleQualityInPlayer()
    q = textOf(m.prefs.quality)
    if q = "auto" then
        m.prefs.quality = "high"
    else if q = "high" then
        m.prefs.quality = "medium"
    else if q = "medium" then
        m.prefs.quality = "low"
    else
        m.prefs.quality = "auto"
    end if
    savePrefs(m.prefs)
    applyVideoQuality()
    renderPlayerMenu()
end sub

sub seekRelative(delta as integer)
    if m.playback = invalid or m.playback.live = true then return
    newPos = m.player.position + delta
    if newPos < 0 then newPos = 0
    dur = m.player.duration
    if dur > 0 and newPos > dur - 1 then newPos = dur - 1
    if newPos < 0 then newPos = 0
    m.player.seek = newPos
end sub

sub onOverlaySelected()
    if m.overlayList.content = invalid then return
    index = m.overlayList.itemSelected
    if index < 0 then return
    item = m.overlayList.content.getChild(index)
    if item = invalid then return
    action = textOf(item.iAct)
    if action = "retryPlay" then
        retryNow()
    else if action = "exitPlayer" then
        closePlayer()
    else if action = "menuAudio" then
        cycleAudioTrack()
    else if action = "menuSubs" then
        cycleSubtitleTrack()
    else if action = "menuQuality" then
        cycleQualityInPlayer()
    else if action = "menuClose" then
        closePlayerMenu()
    end if
end sub

' ---------- Voltar e teclas ----------

function handleBack() as boolean
    if m.screen = "pin" then
        cancelPin()
        return true
    end if
    if m.screen = "detail" then
        renderScreen(m.detailFrom)
        return true
    end if
    if m.screen = "search" then
        showHome()
        return true
    end if
    if m.screen = "error" then
        showLogin("")
        return true
    end if
    if m.screen = "settings" then
        if m.settingsSub <> "" then
            m.settingsSub = ""
            renderSettings()
        else
            showHome()
        end if
        return true
    end if
    if m.screen = "movies" then
        if m.movieGroup <> "" then
            m.movieGroup = ""
            renderMovies()
        else
            showHome()
        end if
        return true
    end if
    if m.screen = "series" then
        if m.seriesGroup <> "" then
            m.seriesGroup = ""
            renderSeries()
        else
            showHome()
        end if
        return true
    end if
    if m.screen = "live" then
        if m.liveGroup <> "" then
            m.liveGroup = ""
            renderLive()
        else
            showHome()
        end if
        return true
    end if
    return false
end function

function onKeyEvent(key as string, press as boolean) as boolean
    if press <> true then return false

    if m.screen = "playerError" then
        if key = "back" then
            closePlayer()
            return true
        end if
        return false
    end if

    if m.screen = "player" then
        if m.overlayMode = "next" then
            if key = "back" then
                m.nextTimer.control = "stop"
                m.nextInfo = invalid
                closePlayer()
                return true
            end if
            if key = "play" or key = "select" then
                playNextNow()
                return true
            end if
            return true
        end if
        if m.menuOpen = true then
            if key = "back" then
                closePlayerMenu()
                return true
            end if
            return false
        end if
        if key = "back" then
            closePlayer()
            return true
        end if
        if key = "up" or key = "down" or key = "info" then
            openPlayerMenu()
            return true
        end if
        if key = "replay" or key = "instant_replay" then
            seekRelative(-10)
            return true
        end if
        if key = "play" or key = "select" then
            if m.player.state = "playing" then
                m.player.control = "pause"
            else
                m.player.control = "play"
            end if
            return true
        end if
        if key = "pause" then
            m.player.control = "pause"
            return true
        end if
        return false
    end if

    if m.screen = "pin" then
        if key = "back" then
            cancelPin()
            return true
        end if
        return false
    end if

    if m.screen = "login" then
        if key = "down" then
            if m.serverBox.hasFocus() then
                m.userBox.setFocus(true)
            else if m.userBox.hasFocus() then
                m.passBox.setFocus(true)
            else if m.passBox.hasFocus() then
                m.urlBox.setFocus(true)
            else if m.urlBox.hasFocus() then
                m.loginActions.setFocus(true)
            else
                return false
            end if
            return true
        end if
        if key = "up" then
            if m.loginActions.hasFocus() then
                m.urlBox.setFocus(true)
            else if m.urlBox.hasFocus() then
                m.passBox.setFocus(true)
            else if m.passBox.hasFocus() then
                m.userBox.setFocus(true)
            else if m.userBox.hasFocus() then
                m.serverBox.setFocus(true)
            else
                return false
            end if
            return true
        end if
        return false
    end if

    if key = "back" then
        if handleBack() then return true
        return false
    end if

    if key = "right" then
        if m.screen = "search" and m.searchBox.hasFocus() then
            m.searchBox.setFocus(false)
            m.list.setFocus(true)
            return true
        end if
        if m.nav.hasFocus() then
            focusContent()
            return true
        end if
    end if

    if key = "left" then
        if m.list.hasFocus() and (m.screen = "home" or m.screen = "movies" or m.screen = "series" or m.screen = "live" or m.screen = "settings" or m.screen = "search") then
            m.nav.setFocus(true)
            return true
        end if
    end if

    if key = "down" and m.screen = "search" and m.searchBox.hasFocus() then
        m.list.setFocus(true)
        return true
    end if

    if key = "up" and m.screen = "search" and m.list.hasFocus() then
        m.searchBox.setFocus(true)
        return true
    end if

    return false
end function
