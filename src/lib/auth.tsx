import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Etapa = "verificacao" | "ok";

export function useSessao() {
  const [usuario, setUsuario] = useState<{ nome: string; email: string } | null>(null);
  const [etapa, setEtapa] = useState<Etapa>("verificacao");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    let cancelarAssinatura: (() => void) | undefined;

    async function checar() {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!sessionData.session) {
          if (ativo) {
            setUsuario(null);
            setEtapa("verificacao");
            setErro(null);
            setCarregando(false);
          }
          return;
        }

        const { data: aalData, error: aalError } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aalError) throw aalError;
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;

        if (ativo) {
          const autenticado = aalData.currentLevel === "aal2" && userData.user !== null;
          const nome = userData.user?.user_metadata["nome"];
          setUsuario(
            autenticado
              ? {
                  nome: typeof nome === "string" ? nome : (userData.user.email ?? "Usuário"),
                  email: userData.user.email ?? "",
                }
              : null,
          );
          setEtapa(autenticado ? "ok" : "verificacao");
          setErro(null);
          setCarregando(false);
        }
      } catch (error) {
        if (ativo) {
          setUsuario(null);
          setEtapa("verificacao");
          setErro(error instanceof Error ? error.message : "Não foi possível verificar a sessão.");
          setCarregando(false);
        }
      }
    }

    try {
      void checar();
      const { data } = supabase.auth.onAuthStateChange(() => {
        window.setTimeout(() => {
          if (ativo) void checar();
        }, 0);
      });
      cancelarAssinatura = () => data.subscription.unsubscribe();
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível iniciar a sessão.");
      setCarregando(false);
    }

    return () => {
      ativo = false;
      cancelarAssinatura?.();
    };
  }, []);

  return { sessao: usuario, usuario, etapa, carregando, erro };
}

export function nomeExibicao(usuario: { nome: string } | null) {
  return usuario?.nome ?? "";
}

export async function sair() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
