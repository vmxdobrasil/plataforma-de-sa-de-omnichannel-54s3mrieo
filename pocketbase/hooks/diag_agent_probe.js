// ARQUIVO NEUTRALIZADO — endpoint de diagnóstico removido em 10/11/2026.
//
// Este hook existiu apenas para validar a resposta real dos agentes da Equipe
// Bônus (prompt, ferramentas e memória) durante a implementação. A rota
// /backend/v1/diag/agent-probe NÃO é mais registrada.
//
// O arquivo é mantido vazio em vez de excluído porque o deploy do Skip Cloud
// falha ao tentar remover um hook cujo arquivo não está mais no repositório
// ("file not found on pod"). Sem routerAdd aqui, nenhuma rota é registrada e o
// endpoint deixa de existir — que é o resultado que importa.
