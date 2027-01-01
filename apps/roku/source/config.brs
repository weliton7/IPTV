' Lista de servidores do provedor (mesma ordem de apps/web/public/servers.json).
function providerServers() as object
    return [
        { id: "dns1", label: "DNS 1", url: "http://whdhehshe.top" },
        { id: "dns2", label: "DNS 2", url: "http://qualquerdnsok.shop" },
        { id: "dns3", label: "DNS 3", url: "http://28xbwo37x.top" },
        { id: "alt", label: "Alternativo", url: "http://37274eyrw.shop" }
    ]
end function

function primaryServer() as object
    servers = providerServers()
    return servers[0]
end function

' Painel de gerenciamento de usuários (Supabase): mesma URL e chave pública do
' app web (apps/web/.env.local). Sem os dois valores o app abre no login manual.
function activationUrl() as string
    return "https://xwrledebxjidcncybqwh.supabase.co"
end function

function activationAnonKey() as string
    return "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh3cmxlZGVieGppZGNuY3licXdoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgzNTkwNDAsImV4cCI6MjExMzkzNTA0MH0.19H2uRC4XWoGK_sNdZNPqwYg43bm2BYN2oiy4VDgAGM"
end function
