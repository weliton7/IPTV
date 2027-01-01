' Consulta o painel de gerenciamento fora da thread da interface.
' Devolve em `result`: { status: "active"|"blocked"|"error", error, profile, deviceId }.
sub init()
    m.top.functionName = "runTask"
end sub

sub runTask()
    deviceId = textOf(m.top.deviceId)
    if deviceId = "" then
        m.top.result = { status: "error", error: "Não foi possível ler o código deste aparelho.", profile: invalid, deviceId: "" }
        return
    end if
    result = requestActivation(deviceId)
    if not isAA(result) then
        result = { status: "error", error: "Não foi possível verificar a ativação. Tente novamente.", profile: invalid }
    end if
    result.deviceId = deviceId
    m.top.result = result
end sub
