import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuthManager, decodificarJwt } from '../src/core/AuthManager.js';

const CHAVE_SESSAO = 'codequest_sessao';

/** Monta um JWT falso (só o payload importa; a assinatura não é verificada). */
function jwtFalso(payload) {
  const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64({ alg: 'RS256' })}.${b64(payload)}.assinatura`;
}

describe('decodificarJwt', () => {
  it('lê o payload de um JWT', () => {
    const token = jwtFalso({ sub: '123', name: 'Ana', email: 'ana@x.com' });
    expect(decodificarJwt(token)).toMatchObject({ sub: '123', name: 'Ana' });
  });

  it('lê acentos corretamente (UTF-8)', () => {
    const token = jwtFalso({ sub: '1', name: 'João Concéição' });
    expect(decodificarJwt(token).name).toBe('João Concéição');
  });

  it('rejeita token sem payload', () => {
    expect(() => decodificarJwt('semtoken')).toThrow();
  });
});

describe('AuthManager', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { delete globalThis.google; vi.restoreAllMocks(); });

  describe('modo convidado', () => {
    it('cria um usuário convidado e persiste a sessão', () => {
      const auth = new AuthManager({ storage: localStorage });
      const u = auth.entrarComoConvidado();

      expect(u).toMatchObject({ id: 'convidado', provedor: 'convidado' });
      expect(auth.logado()).toBe(true);
      expect(JSON.parse(localStorage.getItem(CHAVE_SESSAO)).provedor).toBe('convidado');
    });

    it('funciona mesmo sem client id do Google', () => {
      const auth = new AuthManager({ storage: localStorage });
      expect(auth.googleDisponivel).toBe(false);
      expect(() => auth.entrarComoConvidado()).not.toThrow();
    });
  });

  describe('sessão persistida', () => {
    it('restaura o usuário salvo ao instanciar', () => {
      localStorage.setItem(CHAVE_SESSAO, JSON.stringify({
        id: 'g-1', nome: 'Ana', provedor: 'google'
      }));
      const auth = new AuthManager({ storage: localStorage });
      expect(auth.usuario).toMatchObject({ id: 'g-1', provedor: 'google' });
    });

    it('ignora sessão malformada', () => {
      localStorage.setItem(CHAVE_SESSAO, '{quebrado');
      expect(new AuthManager({ storage: localStorage }).usuario).toBeNull();
      localStorage.setItem(CHAVE_SESSAO, JSON.stringify({ nome: 'sem id' }));
      expect(new AuthManager({ storage: localStorage }).usuario).toBeNull();
    });

    it('sair() limpa memória e storage', () => {
      const auth = new AuthManager({ storage: localStorage });
      auth.entrarComoConvidado();
      auth.sair();
      expect(auth.logado()).toBe(false);
      expect(auth.obterToken()).toBeNull();
      expect(localStorage.getItem(CHAVE_SESSAO)).toBeNull();
    });
  });

  describe('login com Google', () => {
    it('googleDisponivel reflete a presença do client id', () => {
      expect(new AuthManager({ clientId: 'abc.apps.googleusercontent.com', storage: localStorage })
        .googleDisponivel).toBe(true);
    });

    it('entrarComGoogle aplica a credencial e vira usuário google', async () => {
      let callbackGoogle;
      globalThis.google = {
        accounts: { id: {
          initialize: cfg => { callbackGoogle = cfg.callback; },
          prompt: () => callbackGoogle({
            credential: jwtFalso({ sub: '99', name: 'Bit', email: 'b@x.com', picture: 'p.png' })
          })
        } }
      };
      const auth = new AuthManager({
        clientId: 'abc', storage: localStorage,
        carregarScript: () => Promise.resolve()
      });

      const usuario = await auth.entrarComGoogle();

      expect(usuario).toMatchObject({ id: '99', nome: 'Bit', email: 'b@x.com', provedor: 'google' });
      expect(auth.obterToken()).toBeTypeOf('string');
      expect(auth.usuario.id).toBe('99');
    });

    it('entrarComGoogle rejeita sem client id', async () => {
      const auth = new AuthManager({ storage: localStorage, carregarScript: () => Promise.resolve() });
      await expect(auth.entrarComGoogle()).rejects.toThrow();
    });

    it('entrarComGoogle rejeita quando o prompt não é exibido', async () => {
      globalThis.google = {
        accounts: { id: {
          initialize: vi.fn(),
          prompt: cb => cb({ isNotDisplayed: () => true, isSkippedMoment: () => false })
        } }
      };
      const auth = new AuthManager({
        clientId: 'abc', storage: localStorage, carregarScript: () => Promise.resolve()
      });
      await expect(auth.entrarComGoogle()).rejects.toThrow();
    });

    describe('botão oficial invisível por cima do nosso', () => {
      /** Google falso que guarda a configuração e o botão desenhado. */
      function googleFalso({ notificacao } = {}) {
        const id = {
          initialize: vi.fn(cfg => { id.callback = cfg.callback; }),
          prompt: vi.fn(cb => cb?.(notificacao)),
          renderButton: vi.fn()
        };
        globalThis.google = { accounts: { id } };
        return id;
      }
      const novoAuth = (extra = {}) => new AuthManager({
        clientId: 'abc', storage: localStorage, carregarScript: () => Promise.resolve(), ...extra
      });
      const naoExibido = { isNotDisplayed: () => true, isSkippedMoment: () => false };

      it('desenha o botão oficial no conteiner e entra quando o jogador clica nele', async () => {
        const id = googleFalso();
        const conteiner = document.createElement('div');
        const aoEntrar = vi.fn();

        const pronto = await novoAuth().prepararBotaoGoogle(conteiner, { aoEntrar, largura: 250 });

        expect(pronto).toBe(true);
        expect(id.renderButton).toHaveBeenCalledWith(conteiner,
          expect.objectContaining({ size: 'large', width: 250, locale: 'pt-BR' }));
        expect(id.prompt).not.toHaveBeenCalled();          // não depende do One Tap

        id.callback({ credential: jwtFalso({ sub: '42', name: 'Ana' }) });
        expect(aoEntrar).toHaveBeenCalledWith(expect.objectContaining({ id: '42', provedor: 'google' }));
      });

      it.each([[120, 200], [1000, 400], [undefined, 300]])(
        'ajusta a largura %p para %p (limites do Google)', async (largura, esperado) => {
          const id = googleFalso();
          await novoAuth().prepararBotaoGoogle(document.createElement('div'), { aoEntrar: vi.fn(), largura });
          expect(id.renderButton.mock.calls[0][1].width).toBe(esperado);
        });

      it('janela fechada sem login: não entra e o botão continua valendo', async () => {
        const id = googleFalso();
        const aoEntrar = vi.fn();
        await novoAuth().prepararBotaoGoogle(document.createElement('div'), { aoEntrar });
        id.callback({ credential: null });
        expect(aoEntrar).not.toHaveBeenCalled();
        id.callback({ credential: jwtFalso({ sub: '1' }) });
        expect(aoEntrar).toHaveBeenCalledTimes(1);
      });

      it('credencial estragada vai para aoErro', async () => {
        const id = googleFalso();
        const aoErro = vi.fn();
        await novoAuth().prepararBotaoGoogle(document.createElement('div'), { aoEntrar: vi.fn(), aoErro });
        id.callback({ credential: 'nao-e-um-jwt' });
        expect(aoErro).toHaveBeenCalledWith(expect.any(Error));
      });

      it('credencial estragada sem aoErro não derruba nada', async () => {
        const id = googleFalso();
        await novoAuth().prepararBotaoGoogle(document.createElement('div'), { aoEntrar: vi.fn() });
        expect(() => id.callback({ credential: 'nao-e-um-jwt' })).not.toThrow();
      });

      it('devolve false sem client id, sem conteiner ou se o Google não carregar', async () => {
        googleFalso();
        const div = document.createElement('div');
        expect(await new AuthManager({ storage: localStorage }).prepararBotaoGoogle(div)).toBe(false);
        expect(await novoAuth().prepararBotaoGoogle(null)).toBe(false);
        expect(await novoAuth({ carregarScript: () => Promise.reject(new Error('offline')) })
          .prepararBotaoGoogle(div)).toBe(false);
      });

      it('devolve false se a biblioteca do Google não souber desenhar o botão', async () => {
        const id = googleFalso();
        delete id.renderButton;
        expect(await novoAuth().prepararBotaoGoogle(document.createElement('div'), { aoEntrar: vi.fn() }))
          .toBe(false);
      });

      it('o One Tap pelo teclado não estraga o botão oficial, mesmo quando falha', async () => {
        const id = googleFalso({ notificacao: naoExibido });
        const aoEntrar = vi.fn();
        const auth = novoAuth();
        await auth.prepararBotaoGoogle(document.createElement('div'), { aoEntrar });

        await expect(auth.entrarComGoogle()).rejects.toThrow(/Não foi possível abrir/);

        // depois da falha, o clique no botão oficial volta a funcionar
        id.callback({ credential: jwtFalso({ sub: '9' }) });
        expect(aoEntrar).toHaveBeenCalledWith(expect.objectContaining({ id: '9' }));
      });

      it('One Tap aberto normalmente não é tratado como falha', async () => {
        const id = googleFalso({ notificacao: { isNotDisplayed: () => false, isSkippedMoment: () => false } });
        const login = novoAuth().entrarComGoogle();
        await vi.waitFor(() => expect(id.callback).toBeTypeOf('function'));
        id.callback({ credential: jwtFalso({ sub: '5' }) });
        await expect(login).resolves.toMatchObject({ id: '5' });
      });

      it('ignora notificação vazia e respostas depois da decisão', async () => {
        const id = googleFalso({ notificacao: undefined });
        const login = novoAuth().entrarComGoogle();
        await vi.waitFor(() => expect(id.callback).toBeTypeOf('function'));
        const resposta = id.callback;
        resposta({ credential: jwtFalso({ sub: '6' }) });
        resposta({ credential: null });                     // já decidido: ignorado
        await expect(login).resolves.toMatchObject({ id: '6' });
      });

      it('aviso de "não exibido" que chega depois do login é ignorado', async () => {
        const id = googleFalso();
        let avisar;
        id.prompt = vi.fn(cb => { avisar = cb; });
        const login = novoAuth().entrarComGoogle();
        await vi.waitFor(() => expect(avisar).toBeTypeOf('function'));
        id.callback({ credential: jwtFalso({ sub: '8' }) });
        avisar(naoExibido);
        await expect(login).resolves.toMatchObject({ id: '8' });
      });

      it('credencial estragada no One Tap rejeita', async () => {
        const id = googleFalso({ notificacao: undefined });
        const login = novoAuth().entrarComGoogle();
        await vi.waitFor(() => expect(id.callback).toBeTypeOf('function'));
        id.callback({ credential: 'nao-e-um-jwt' });
        await expect(login).rejects.toThrow();
      });
    });

    it('entrarComGoogle rejeita se o jogador cancelar (sem credencial)', async () => {
      let callbackGoogle;
      globalThis.google = {
        accounts: { id: {
          initialize: cfg => { callbackGoogle = cfg.callback; },
          prompt: () => callbackGoogle({ credential: null })
        } }
      };
      const auth = new AuthManager({
        clientId: 'abc', storage: localStorage, carregarScript: () => Promise.resolve()
      });
      await expect(auth.entrarComGoogle()).rejects.toThrow(/cancelado/);
    });

    it('propaga falha no carregamento do script', async () => {
      const auth = new AuthManager({
        clientId: 'abc', storage: localStorage,
        carregarScript: () => Promise.reject(new Error('offline'))
      });
      await expect(auth.entrarComGoogle()).rejects.toThrow('offline');
    });
  });

  describe('idToken entre recarregamentos', () => {
    const daquiUmaHora = () => Math.floor(Date.now() / 1000) + 3600;

    function logarComGoogle(payload) {
      let cb;
      globalThis.google = {
        accounts: { id: {
          initialize: c => { cb = c.callback; },
          prompt: () => cb({ credential: jwtFalso(payload) })
        } }
      };
      const auth = new AuthManager({
        clientId: 'abc', storage: localStorage, carregarScript: () => Promise.resolve()
      });
      return auth.entrarComGoogle().then(() => auth);
    }

    it('tokenValido reflete a validade do exp', async () => {
      const semLogin = new AuthManager({ storage: localStorage });
      expect(semLogin.tokenValido()).toBe(false);

      const auth = await logarComGoogle({ sub: '1', name: 'A', exp: daquiUmaHora() });
      expect(auth.tokenValido()).toBe(true);
    });

    it('uma nova instância reaproveita o token salvo se ainda vale', async () => {
      await logarComGoogle({ sub: '7', name: 'Bit', exp: daquiUmaHora() });

      const outra = new AuthManager({ storage: localStorage });
      expect(outra.usuario).toMatchObject({ id: '7', provedor: 'google' });
      expect(outra.tokenValido()).toBe(true);
      expect(outra.obterToken()).toBeTypeOf('string');
    });

    it('token expirado não é reaproveitado, mas o perfil continua', () => {
      localStorage.setItem(CHAVE_SESSAO, JSON.stringify({
        id: '7', nome: 'Bit', provedor: 'google',
        idToken: 'x.y.z', exp: Date.now() - 1000
      }));
      const auth = new AuthManager({ storage: localStorage });
      expect(auth.usuario).toMatchObject({ id: '7', provedor: 'google' });
      expect(auth.tokenValido()).toBe(false);
      expect(auth.obterToken()).toBeNull();
    });

    it('renovarTokenSilencioso pega um token novo pelo One Tap', async () => {
      localStorage.setItem(CHAVE_SESSAO, JSON.stringify({ id: '7', nome: 'Bit', provedor: 'google' }));
      let cb;
      globalThis.google = {
        accounts: { id: {
          initialize: c => { cb = c.callback; },
          prompt: () => cb({ credential: jwtFalso({ sub: '7', name: 'Bit', exp: daquiUmaHora() }) })
        } }
      };
      const auth = new AuthManager({
        clientId: 'abc', storage: localStorage, carregarScript: () => Promise.resolve()
      });
      expect(auth.tokenValido()).toBe(false);

      const renovado = await auth.renovarTokenSilencioso();
      expect(renovado).toMatchObject({ id: '7', provedor: 'google' });
      expect(auth.tokenValido()).toBe(true);
    });

    it('renovarTokenSilencioso devolve null sem client id', async () => {
      localStorage.setItem(CHAVE_SESSAO, JSON.stringify({ id: '7', nome: 'Bit', provedor: 'google' }));
      const auth = new AuthManager({ storage: localStorage, carregarScript: () => Promise.resolve() });
      expect(await auth.renovarTokenSilencioso()).toBeNull();
    });
  });
});
