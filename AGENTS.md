# Fluxo de desenvolvimento do Cripta sem Fim

- A branch `main` (equivalente à master) é de produção; não fazer alterações diretamente nela.
- Implementar todas as novas alterações na branch `develop` ou em branches de funcionalidade derivadas dela.
- Validar o código e as mecânicas alteradas. Abrir pull request para `main` quando a versão estiver pronta.
- Não mesclar nem publicar a nova versão de produção sem aprovação explícita do proprietário. O instalador consulta as releases estáveis do GitHub.
- Nunca publicar releases estáveis a partir de uma branch de desenvolvimento, inclusive por execução manual do workflow.
