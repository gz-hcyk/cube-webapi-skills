import { createRouter, createWebHistory } from 'vue-router';
import { isAuthed } from '@/api/token';
import { APP_TITLE, DEFAULT_ROUTE } from '@/config/app';
import BasicLayout from '@/layouts/BasicLayout.vue';

/**
 * 路由（落位：src/router/index.ts，替换 create-vue 生成的同名文件）
 *
 * 关键设计：业务路由**只有一条** `/:area/:controller`。
 * 菜单来自后端，前端不再为每个实体注册路由——这是"模板继承"在路由层的体现。
 * 需要专属页面的控制器，再追加一条静态路由（静态优先于动态匹配）。
 *
 * B-08：`/403`、`/404` 是**静态路由 + 业务布局**下的错误页（403 要保住侧栏上下文）；
 * `pathMatch` 兜底改跳 404 页，而不是静默重定向首页（用户不知道地址错了）。
 */
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true, title: '登录' },
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('@/views/RegisterView.vue'),
      meta: { public: true, title: '注册' },
    },
    {
      // A-03 找回密码（两步重置）
      path: '/forgot-password',
      name: 'forgot-password',
      component: () => import('@/views/ForgotPasswordView.vue'),
      meta: { public: true, title: '找回密码' },
    },
    {
      // A-04 激活（链接直达 / 验证码激活；版本未内置时显式降级）
      path: '/activate',
      name: 'activate',
      component: () => import('@/views/ActivateView.vue'),
      meta: { public: true, title: '账号激活' },
    },
    {
      // A-07 第三方登录回跳（token/code/error 三分支）
      path: '/sso-callback',
      name: 'sso-callback',
      component: () => import('@/views/SsoCallbackView.vue'),
      meta: { public: true, title: '第三方登录' },
    },
    {
      path: '/',
      component: BasicLayout,
      redirect: DEFAULT_ROUTE,
      children: [
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/DashboardView.vue'),
          meta: { title: '工作台' },
        },
        {
          // F-02 消息中心：静态路由（不在后端菜单里，入口是顶栏铃铛）
          path: 'notify',
          name: 'notify',
          component: () => import('@/views/NotifyCenterView.vue'),
          meta: { title: '消息中心' },
        },
        {
          // G-01/G-02/G-03 个人中心与安全中心（B-03 入口的落点页；?tab=password 直达改密）
          path: 'account',
          name: 'account',
          component: () => import('@/views/AccountView.vue'),
          meta: { title: '个人中心' },
        },
        {
          // 后端菜单 url 归一化后形如 /Admin/User；带子路径的（/Admin/User/Detail）也能接住
          path: ':area/:controller/:rest(.*)*',
          name: 'entity',
          component: () => import('@/views/EntityView.vue'),
          props: true,
        },
        {
          // 403/404 挂在业务布局下：保住侧栏与顶栏，用户能直接导航回可用的页面
          path: ':code(403|404)',
          name: 'error',
          component: () => import('@/views/ErrorView.vue'),
          props: true,
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { public: true, title: '页面不存在' },
    },
  ],
});

router.beforeEach((to) => {
  const authed = isAuthed();

  if (!to.meta.public && !authed) {
    return { path: '/login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } };
  }
  if (to.path === '/login' && authed) return { path: DEFAULT_ROUTE };
  return true;
});

router.afterEach((to) => {
  const title = to.meta.title as string | undefined;
  document.title = title ? `${title} · ${APP_TITLE}` : APP_TITLE;
});

export default router;
