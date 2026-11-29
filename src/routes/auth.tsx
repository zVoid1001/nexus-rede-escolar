import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import { useSessao } from "@/lib/auth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — NEXUS Inventário e Certificação de Rede" },
      {
        name: "description",
        content: "Entre com seu e-mail, senha e código do aplicativo autenticador.",
      },
      { property: "og:title", content: "Entrar — NEXUS" },
      { property: "og:description", content: "Acesso seguro ao sistema NEXUS." },
    ],
  }),
  component: Autenticacao,
});

type Fase = "credenciais" | "codigo" | "configurar";

function Autenticacao() {
  const navigate = useNavigate();
  const { sessao, carregando, erro: erroSessao } = useSessao();
  const aoAcessar = useCallback(() => navigate({ to: "/", replace: true }), [navigate]);

  useEffect(() => {
    if (!carregando && sessao) aoAcessar();
  }, [carregando, sessao, aoAcessar]);

  if (carregando) return <p className="text-sm text-mist">Carregando…</p>;

  return <Verificacao erroSessao={erroSessao} aoAcessar={aoAcessar} />;
}

function Verificacao({
  erroSessao,
  aoAcessar,
}: {
  erroSessao: string | null;
  aoAcessar: () => void;
}) {
  const [fase, setFase] = useState<Fase>("credenciais");
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [codigo, setCodigo] = useState("");
  const [fatorId, setFatorId] = useState("");
  const [qr, setQr] = useState("");
  const [segredo, setSegredo] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  const prepararSegundoFator = useCallback(async () => {
    const { data: nivel, error: erroNivel } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (erroNivel) throw erroNivel;
    if (nivel.currentLevel === "aal2") {
      aoAcessar();
      return;
    }

    const { data: fatores, error: erroFatores } = await supabase.auth.mfa.listFactors();
    if (erroFatores) throw erroFatores;

    const fatorVerificado = fatores.totp.find((fator) => fator.status === "verified");
    if (fatorVerificado) {
      setFatorId(fatorVerificado.id);
      setFase("codigo");
      return;
    }

    for (const fator of fatores.all.filter(
      (item) => item.factor_type === "totp" && item.status === "unverified",
    )) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: fator.id });
      if (error) throw error;
    }

    const { data: novoFator, error: erroCadastro } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "NEXUS",
    });
    if (erroCadastro) throw erroCadastro;

    setFatorId(novoFator.id);
    setSegredo(novoFator.totp.secret);
    setQr(await QRCode.toDataURL(novoFator.totp.uri, { margin: 1, width: 220 }));
    setFase("configurar");
  }, [aoAcessar]);

  useEffect(() => {
    let ativo = true;
    async function continuarSessaoPendente() {
      try {
        const { data, error: erroSessaoAtual } = await supabase.auth.getSession();
        if (erroSessaoAtual) throw erroSessaoAtual;
        if (!data.session || !ativo) return;
        await prepararSegundoFator();
      } catch (error) {
        if (ativo) setErro(mensagemErro(error));
      }
    }
    void continuarSessaoPendente();
    return () => {
      ativo = false;
    };
  }, [prepararSegundoFator]);

  async function entrarOuCriar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro("");
    setMensagem("");
    if (modo === "criar" && senha !== confirmacao) {
      setErro("As senhas não conferem.");
      return;
    }
    setEnviando(true);
    try {
      if (modo === "criar") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password: senha,
          options: {
            data: { nome: nome.trim() },
            emailRedirectTo: `${window.location.origin}/auth`,
          },
        });
        if (error) throw error;
        if (!data.session) {
          setMensagem(
            "Conta criada. Confirme seu e-mail e depois entre para configurar o autenticador.",
          );
          setModo("entrar");
          setSenha("");
          setConfirmacao("");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password: senha,
        });
        if (error) throw error;
      }

      await prepararSegundoFator();
    } catch (error) {
      setErro(mensagemErro(error));
    } finally {
      setEnviando(false);
    }
  }

  async function validarCodigo(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro("");
    if (!/^\d{6}$/.test(codigo)) {
      setErro("Digite os seis números do aplicativo autenticador.");
      return;
    }
    setEnviando(true);
    try {
      const { data: desafio, error: erroDesafio } = await supabase.auth.mfa.challenge({
        factorId: fatorId,
      });
      if (erroDesafio) throw erroDesafio;

      const { error: erroValidacao } = await supabase.auth.mfa.verify({
        factorId: fatorId,
        challengeId: desafio.id,
        code: codigo,
      });
      if (erroValidacao) throw erroValidacao;

      const { data: nivel, error: erroNivel } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (erroNivel) throw erroNivel;
      if (nivel.currentLevel !== "aal2") {
        throw new Error("O segundo fator ainda não foi confirmado. Tente novamente.");
      }
      aoAcessar();
    } catch (error) {
      setErro(mensagemErro(error));
    } finally {
      setEnviando(false);
      setCodigo("");
    }
  }

  async function cancelarSegundoFator() {
    setEnviando(true);
    setErro("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setFase("credenciais");
      setFatorId("");
      setQr("");
      setSegredo("");
    } catch (error) {
      setErro(mensagemErro(error));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md py-6">
      <div className="text-center">
        <p className="text-[11px] uppercase tracking-[0.3em] text-gold">Acesso seguro</p>
        <h1 className="mt-2 font-serif text-4xl text-foreground">NEXUS</h1>
        <p className="mt-2 text-sm text-mist">
          Entre com sua conta e confirme sua identidade no aplicativo autenticador.
        </p>
      </div>

      <div className="mt-8 rounded-xl border border-line bg-panel p-6">
        {erroSessao ? (
          <p role="alert" className="mb-4 text-xs text-fail">
            Não foi possível verificar a sessão: {erroSessao}
          </p>
        ) : null}
        {mensagem ? (
          <p role="status" className="mb-4 text-xs text-gold">
            {mensagem}
          </p>
        ) : null}
        {erro ? (
          <p role="alert" className="mb-4 text-xs text-fail">
            {erro}
          </p>
        ) : null}

        {fase === "credenciais" ? (
          <>
            <h2 className="mb-5 text-lg font-medium text-foreground">
              {modo === "entrar" ? "Entrar na sua conta" : "Criar sua conta"}
            </h2>
            <form onSubmit={entrarOuCriar} className="space-y-4">
              {modo === "criar" ? (
                <CampoAuth
                  id="nome"
                  rotulo="Nome"
                  tipo="text"
                  valor={nome}
                  aoMudar={setNome}
                  obrigatorio
                  autoComplete="name"
                />
              ) : null}
              <CampoAuth
                id="email"
                rotulo="E-mail"
                tipo="email"
                valor={email}
                aoMudar={setEmail}
                obrigatorio
                autoComplete="email"
              />
              <CampoAuth
                id="senha"
                rotulo="Senha"
                tipo="password"
                valor={senha}
                aoMudar={setSenha}
                obrigatorio
                autoComplete={modo === "entrar" ? "current-password" : "new-password"}
                minLength={8}
              />
              {modo === "criar" ? (
                <CampoAuth
                  id="confirmacao"
                  rotulo="Confirmar senha"
                  tipo="password"
                  valor={confirmacao}
                  aoMudar={setConfirmacao}
                  obrigatorio
                  autoComplete="new-password"
                  minLength={8}
                />
              ) : null}
              <button
                type="submit"
                disabled={enviando}
                className="w-full rounded-full bg-gold px-4 py-2.5 text-sm font-semibold text-gold-foreground transition-colors hover:bg-gold/90 disabled:opacity-60"
              >
                {enviando ? "Aguarde…" : modo === "entrar" ? "Continuar" : "Criar conta"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => {
                setErro("");
                setMensagem("");
                setModo(modo === "entrar" ? "criar" : "entrar");
              }}
              className="mt-5 w-full text-center text-xs text-mist hover:text-foreground"
            >
              {modo === "entrar" ? "Não tem uma conta? Criar conta" : "Já tem uma conta? Entrar"}
            </button>
          </>
        ) : fase === "configurar" ? (
          <>
            <h2 className="text-lg font-medium text-foreground">Configure o autenticador</h2>
            <p className="mt-2 text-xs leading-relaxed text-mist">
              Escaneie este QR code com o Google Authenticator ou outro aplicativo compatível.
              Depois, digite o código de seis números gerado pelo aplicativo.
            </p>
            {qr ? (
              <img
                src={qr}
                alt="QR code para configurar o aplicativo autenticador"
                className="mx-auto my-5 rounded-md bg-white p-2"
              />
            ) : null}
            <p className="mb-5 break-all rounded-md bg-panel-2 p-3 font-mono text-[11px] text-mist">
              Chave manual: {segredo}
            </p>
            <form onSubmit={validarCodigo} className="space-y-4">
              <CampoCodigo codigo={codigo} aoMudar={setCodigo} />
              <button
                type="submit"
                disabled={enviando}
                className="w-full rounded-full bg-gold px-4 py-2.5 text-sm font-semibold text-gold-foreground transition-colors hover:bg-gold/90 disabled:opacity-60"
              >
                {enviando ? "Validando…" : "Ativar e entrar"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => void cancelarSegundoFator()}
              disabled={enviando}
              className="mt-4 w-full text-center text-xs text-mist hover:text-foreground"
            >
              Cancelar
            </button>
          </>
        ) : (
          <>
            <h2 className="text-lg font-medium text-foreground">Verificação em duas etapas</h2>
            <p className="mt-2 text-xs leading-relaxed text-mist">
              Digite o código de seis números do aplicativo autenticador para concluir o login.
            </p>
            <form onSubmit={validarCodigo} className="mt-5 space-y-4">
              <CampoCodigo codigo={codigo} aoMudar={setCodigo} />
              <button
                type="submit"
                disabled={enviando}
                className="w-full rounded-full bg-gold px-4 py-2.5 text-sm font-semibold text-gold-foreground transition-colors hover:bg-gold/90 disabled:opacity-60"
              >
                {enviando ? "Validando…" : "Verificar código"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => void cancelarSegundoFator()}
              disabled={enviando}
              className="mt-4 w-full text-center text-xs text-mist hover:text-foreground"
            >
              Usar outra conta
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function CampoAuth({
  id,
  rotulo,
  tipo,
  valor,
  aoMudar,
  obrigatorio,
  autoComplete,
  minLength,
}: {
  id: string;
  rotulo: string;
  tipo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  obrigatorio: boolean;
  autoComplete: string;
  minLength?: number;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="label-eyebrow block">
        {rotulo}
      </label>
      <input
        id={id}
        type={tipo}
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
        required={obrigatorio}
        autoComplete={autoComplete}
        minLength={minLength}
        className="h-11 w-full rounded-md border border-line bg-panel-2 px-3 text-sm text-foreground"
      />
    </div>
  );
}

function CampoCodigo({ codigo, aoMudar }: { codigo: string; aoMudar: (codigo: string) => void }) {
  return (
    <div className="space-y-2">
      <label htmlFor="codigo" className="label-eyebrow block">
        Código do autenticador
      </label>
      <input
        id="codigo"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={codigo}
        onChange={(evento) => aoMudar(evento.target.value.replace(/\D/g, ""))}
        placeholder="000000"
        className="h-12 w-full rounded-md border border-line bg-panel-2 px-3 text-center font-mono text-2xl tracking-[0.5em] text-foreground"
      />
    </div>
  );
}

function mensagemErro(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível concluir a autenticação.";
}
