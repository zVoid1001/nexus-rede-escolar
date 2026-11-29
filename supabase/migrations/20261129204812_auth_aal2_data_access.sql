REVOKE ALL ON TABLE
  public.categorias_cabo,
  public.configuracoes,
  public.limites_norma,
  public.patch_panels,
  public.pontos_rede,
  public.racks,
  public.salas,
  public.switches,
  public.testes_certificacao
FROM anon;

DROP POLICY IF EXISTS "acesso publico categorias" ON public.categorias_cabo;
CREATE POLICY "acesso autenticado categorias" ON public.categorias_cabo
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK ((SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "acesso publico config" ON public.configuracoes;
CREATE POLICY "acesso autenticado config" ON public.configuracoes
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK ((SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "acesso publico limites" ON public.limites_norma;
CREATE POLICY "acesso autenticado limites" ON public.limites_norma
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK ((SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "acesso publico patch panels" ON public.patch_panels;
CREATE POLICY "acesso autenticado patch panels" ON public.patch_panels
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK ((SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "acesso publico pontos" ON public.pontos_rede;
CREATE POLICY "acesso autenticado pontos" ON public.pontos_rede
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK ((SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "acesso publico racks" ON public.racks;
CREATE POLICY "acesso autenticado racks" ON public.racks
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK ((SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "acesso publico salas" ON public.salas;
CREATE POLICY "acesso autenticado salas" ON public.salas
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK ((SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "acesso publico switches" ON public.switches;
CREATE POLICY "acesso autenticado switches" ON public.switches
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK ((SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "acesso publico testes" ON public.testes_certificacao;
CREATE POLICY "acesso autenticado testes" ON public.testes_certificacao
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK ((SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "Usuario le seu perfil" ON public.profiles;
CREATE POLICY "Usuario le seu perfil" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id AND (SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "Usuario atualiza seu perfil" ON public.profiles;
CREATE POLICY "Usuario atualiza seu perfil" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id AND (SELECT auth.jwt() ->> 'aal') = 'aal2')
  WITH CHECK (auth.uid() = id AND (SELECT auth.jwt() ->> 'aal') = 'aal2');

DROP POLICY IF EXISTS "Usuario cria seu perfil" ON public.profiles;
CREATE POLICY "Usuario cria seu perfil" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id AND (SELECT auth.jwt() ->> 'aal') = 'aal2');