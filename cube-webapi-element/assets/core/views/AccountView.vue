<template>
  <section class="cube-page account-page">
    <!-- 头卡（B-03/G-01）：头像 + 显示名 + 角色 + 登录统计 -->
    <el-card class="cube-card account-head" shadow="never" v-loading="loading">
      <div class="account-head__body">
        <el-badge :is-dot="!!form.avatar" :offset="[-4, 4]">
          <el-avatar :size="56" :src="avatarUrl || undefined" class="account-head__avatar">
            {{ (headerName || 'U').slice(0, 1).toUpperCase() }}
          </el-avatar>
        </el-badge>
        <div class="account-head__meta">
          <h2>{{ headerName || $t('个人中心') }}</h2>
          <div class="account-head__roles">
            <el-tag v-for="r in form.roleNames" :key="r" size="small" effect="plain" round>{{ r }}</el-tag>
            <span v-if="!form.roleNames.length" class="account-muted">{{ $t('暂无角色') }}</span>
          </div>
        </div>
        <div class="account-head__stats">
          <div v-for="s in headerStats" :key="s.label" class="account-head__stat">
            <span class="account-head__stat-value">{{ s.value }}</span>
            <span class="account-head__stat-label">{{ s.label }}</span>
          </div>
        </div>
      </div>
    </el-card>

    <el-card class="cube-card" shadow="never">
      <el-tabs v-model="tab" @tab-change="onTabChange">
        <!-- ═══════════════ G-01 基本资料 ═══════════════ -->
        <el-tab-pane :label="$t('基本资料')" name="basic">
          <el-alert v-if="error" type="error" :title="error" :closable="false" show-icon class="acc-alert" />

          <el-form v-else label-width="110px" class="account-form" @submit.prevent>
            <el-form-item :label="$t('登录名')">
              <el-input v-model="form.name" disabled />
            </el-form-item>
            <el-form-item :label="$t('显示名')">
              <el-input v-model="form.displayName" :maxlength="50" />
            </el-form-item>
            <el-form-item :label="$t('性别')">
              <el-select v-model="form.sex" style="width: 200px">
                <el-option :label="$t('未知')" :value="0" />
                <el-option :label="$t('男')" :value="1" />
                <el-option :label="$t('女')" :value="2" />
              </el-select>
            </el-form-item>
            <el-form-item :label="$t('生日')">
              <el-date-picker v-model="form.birthday" type="date" value-format="YYYY-MM-DD" style="width: 200px" />
            </el-form-item>
            <el-form-item :label="$t('邮箱')">
              <el-input v-model="form.mail" type="email" />
            </el-form-item>
            <el-form-item :label="$t('手机')">
              <el-input v-model="form.mobile" type="tel" />
            </el-form-item>
            <el-form-item :label="$t('编码')">
              <el-input v-model="form.code" disabled />
            </el-form-item>
            <el-form-item :label="$t('部门')">
              <el-input :model-value="form.departmentName" disabled />
            </el-form-item>
            <el-form-item :label="$t('头像')">
              <div class="account-avatar">
                <el-upload :show-file-list="false" accept="image/*" :http-request="onAvatarUpload">
                  <el-button :loading="uploading">{{ form.avatar ? $t('更换头像') : $t('上传头像') }}</el-button>
                </el-upload>
                <el-image v-if="avatarUrl" :src="avatarUrl" fit="cover" class="account-avatar__preview" />
              </div>
            </el-form-item>
            <el-form-item :label="$t('登录次数')">
              <el-input :model-value="String(form.logins)" disabled style="width: 120px" />
            </el-form-item>
            <el-form-item :label="$t('最后登录')">
              <el-input :model-value="form.lastLogin" disabled />
            </el-form-item>
            <el-form-item :label="$t('最后登录 IP')">
              <el-input :model-value="form.lastLoginIP" disabled />
            </el-form-item>
            <el-form-item :label="$t('备注')">
              <el-input v-model="form.remark" type="textarea" :rows="2" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="saving" @click="saveInfo">{{ $t('保存资料') }}</el-button>
              <el-button :disabled="saving" @click="resetInfo">{{ $t('还原') }}</el-button>
            </el-form-item>
            <el-form-item :label="$t('个人数据')">
              <el-button :icon="Download" @click="exportMyData">{{ $t('导出（JSON）') }}</el-button>
              <span class="account-muted">{{ $t('个人信息可携带权；注销账号无后端端点，不提供按钮') }}</span>
            </el-form-item>
          </el-form>
        </el-tab-pane>

        <!-- ═══════════════ G-02 改密 ═══════════════ -->
        <el-tab-pane :label="$t('修改密码')" name="password">
          <el-form label-width="110px" class="account-form" @submit.prevent>
            <el-form-item v-if="requireOldPass" :label="$t('当前密码')">
              <el-input v-model="pwd.oldPassword" type="password" show-password autocomplete="current-password" />
            </el-form-item>
            <el-alert
              v-else
              type="info"
              :title="$t('SSO 账号（本账号由单点登录托管）密码在此处不校验旧密码')"
              :closable="false"
              class="acc-alert"
            />
            <el-form-item :label="$t('新密码')">
              <el-input v-model="pwd.newPassword" type="password" show-password autocomplete="new-password" />
            </el-form-item>
            <el-form-item :label="$t('确认新密码')">
              <el-input v-model="pwd.confirmPassword" type="password" show-password autocomplete="new-password" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="pwdSaving" @click="changePassword">{{ $t('修改密码') }}</el-button>
            </el-form-item>
          </el-form>

          <!-- ═══════════════ G-03 MFA（mfaAvailable 开关控制显隐） ═══════════════ -->
          <template v-if="mfaAvailable">
            <el-divider content-position="left">{{ $t('两步验证（TOTP）') }}</el-divider>
            <div class="account-mfa">
              <template v-if="mfa.enabled">
                <el-tag type="success" effect="light" round>{{ $t('已启用') }}</el-tag>
                <el-input
                  v-model="mfa.code"
                  :placeholder="$t('输入验证器 6 位验证码以确认关闭')"
                  style="width: 240px"
                  :maxlength="6"
                />
                <el-button type="danger" plain :loading="mfa.loading" @click="disableMfa">{{ $t('关闭两步验证') }}</el-button>
              </template>
              <template v-else>
                <el-tag type="info" effect="light" round>{{ $t('未启用') }}</el-tag>
                <el-button v-if="!mfa.setup" type="primary" plain :loading="mfa.loading" @click="setupMfa">
                  {{ $t('绑定验证器') }}
                </el-button>
                <template v-else>
                  <el-image v-if="mfaSetupQr" :src="mfaSetupQr" fit="contain" class="account-mfa__qr" />
                  <div class="account-muted">{{ $t('或手动输入密钥：') }}<code>{{ mfaSetupKey }}</code></div>
                  <el-input v-model="mfa.code" :placeholder="$t('验证器 6 位验证码')" style="width: 200px" :maxlength="6" />
                  <el-button type="primary" :loading="mfa.loading" @click="activateMfa">{{ $t('确认启用') }}</el-button>
                </template>
              </template>
            </div>
          </template>
        </el-tab-pane>

        <!-- ═══════════════ G-02 第三方授权 ═══════════════ -->
        <el-tab-pane :label="$t('第三方授权')" name="binds" lazy>
          <el-alert
            v-if="bindsError"
            type="warning"
            :title="bindsError"
            :closable="false"
            show-icon
            class="acc-alert"
          />
          <el-table v-else v-loading="bindsLoading" :data="binds" border stripe>
            <el-table-column prop="name" :label="$t('平台')" width="160" />
            <el-table-column prop="nickName" :label="$t('昵称')" min-width="140" />
            <el-table-column prop="createTime" :label="$t('绑定时间')" width="170" />
            <el-table-column :label="$t('操作')" width="100" align="center">
              <template #default="{ row }">
                <el-button link type="danger" @click="unbind(row)">{{ $t('解绑') }}</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :description="$t('暂无第三方绑定')" :image-size="72" />
            </template>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </section>
</template>

<script setup lang="ts">
/**
 * AccountView —— 个人中心 + 安全中心（G-01 / G-02 / G-03，B-03 的落点页）。
 *
 * 端点口径（★ 全部为 6.15.x 实测结论，沿用 tdesign 版验收结果）：
 *   · 资料：GET / POST /Admin/User/Info —— POST 收整个 User 对象，
 *     只传改动字段会把其余字段置空（角色/部门被清）→ **与原始对象合并回传 + PascalCase 双写**；
 *   · 头像：POST /Admin/User/UploadFile（multipart，字段名 file，契约同 FormDialog）；
 *   · 改密：POST /Admin/User/ChangePassword { oldPassword, newPassword, confirmPassword, challengeId }
 *     —— challengeRequired=true 时新密码先经 /Auth/Challenge 公钥加密（复用 api/crypto.ts）；
 *     SSO 账号（ssoName 非空）不需要旧密码；
 *   · MFA：GET /Mfa/Status | /Mfa/Setup → POST /Mfa/Activate | /Mfa/Disable。
 *     **分区显隐以 LoginConfig.security.mfaAvailable 为准**——未开放的部署不给点了必报错的按钮；
 *   · 第三方：GET /Admin/User/Binds（权威，不是 UserConnect 实体表）→ GET /Sso/UnBind?id=（GET！）；
 *   · 注销账号：**无 User/CloseAccount 端点**，不做按钮；保留导出个人数据（User/ExportFile）。
 */
import { computed, onMounted, reactive, ref } from 'vue';
import { t } from '@/locales';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox, type UploadRequestOptions } from 'element-plus';
import { Download } from '@element-plus/icons-vue';
import http, { API_BASE, getApi, getRaw, postApi, postRaw, serverUrl } from '@/api/http';
import { encryptPassword } from '@/api/crypto';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const route = useRoute();

type TabKey = 'basic' | 'password' | 'binds';
const tab = ref<TabKey>(String(route.query.tab ?? 'basic') === 'password' ? 'password' : 'basic');

const loading = ref(false);
const saving = ref(false);
const error = ref('');

let originalUser: Record<string, any> = {};
const form = reactive<Record<string, any>>({
  id: '',
  name: '',
  displayName: '',
  sex: 0,
  birthday: '',
  mail: '',
  mobile: '',
  code: '',
  avatar: '',
  remark: '',
  logins: 0,
  lastLogin: '',
  lastLoginIP: '',
  roleNames: [] as string[],
  departmentName: '',
  ssoName: '',
});

function pick(obj: any, ...keys: string[]): any {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return undefined;
}

function readRoles(d: any): string[] {
  const arr = pick(d, 'roles', 'Roles', 'roleNames', 'RoleNames');
  if (Array.isArray(arr)) {
    return arr
      .map((r: any) => (typeof r === 'string' ? r : String(pick(r, 'name', 'Name', 'displayName', 'DisplayName') ?? '')))
      .filter(Boolean);
  }
  const one = pick(d, 'roleName', 'RoleName', 'role', 'Role');
  return one ? [String(typeof one === 'string' ? one : (pick(one, 'name', 'Name') ?? ''))].filter(Boolean) : [];
}

async function loadInfo() {
  loading.value = true;
  error.value = '';
  try {
    const env = await getApi<any>('/Admin/User/Info');
    if (env.code !== 0) throw new Error(env.message || '加载用户资料失败');
    const d = env.data ?? {};
    originalUser = d;
    form.id = pick(d, 'id', 'ID') ?? '';
    form.name = String(pick(d, 'name', 'Name') ?? '');
    form.displayName = String(pick(d, 'displayName', 'DisplayName') ?? '');
    form.sex = Number(pick(d, 'sex', 'Sex') ?? 0) || 0;
    form.birthday = String(pick(d, 'birthday', 'Birthday') ?? '');
    form.mail = String(pick(d, 'mail', 'Mail', 'email', 'Email') ?? '');
    form.mobile = String(pick(d, 'mobile', 'Mobile') ?? '');
    form.code = String(pick(d, 'code', 'Code') ?? '');
    form.avatar = String(pick(d, 'avatar', 'Avatar') ?? '');
    form.remark = String(pick(d, 'remark', 'Remark') ?? '');
    form.logins = Number(pick(d, 'logins', 'Logins') ?? 0) || 0;
    form.lastLogin = String(pick(d, 'lastLogin', 'LastLogin') ?? '');
    form.lastLoginIP = String(pick(d, 'lastLoginIP', 'LastLoginIP') ?? '');
    form.roleNames = readRoles(d);
    form.departmentName = String(pick(d, 'departmentName', 'DepartmentName') ?? '');
    form.ssoName = String(pick(d, 'ssoName', 'SsoName') ?? '');
  } catch (e: any) {
    error.value = e?.message || '加载用户资料失败';
  } finally {
    loading.value = false;
  }
}

const headerName = computed(() => form.displayName || form.name);
const headerStats = computed(() => [
  { label: '登录次数', value: form.logins ?? 0 },
  { label: '角色', value: form.roleNames.length },
  { label: '部门', value: form.departmentName || '—' },
  { label: '最后登录 IP', value: form.lastLoginIP || '—' },
]);
const avatarUrl = computed(() => (form.avatar ? serverUrl(form.avatar) : ''));

async function saveInfo() {
  saving.value = true;
  try {
    // 整对象合并回传（防 Copy(null) 清空）+ PascalCase 双写（后端按实体属性绑定）
    const payload: Record<string, any> = {
      ...originalUser,
      ...form,
      Name: form.name,
      DisplayName: form.displayName,
      Sex: form.sex,
      Birthday: form.birthday || null,
      Mail: form.mail,
      Mobile: form.mobile,
      Code: form.code,
      Avatar: form.avatar,
      Remark: form.remark,
    };
    const env = await postApi<any>('/Admin/User/Info', payload);
    if (env.code !== 0) throw new Error(env.message || '保存失败');
    ElMessage.success(t('资料已保存'));
    await loadInfo();
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败');
  } finally {
    saving.value = false;
  }
}

function resetInfo() {
  if (originalUser) {
    loadInfo();
    ElMessage.info(t('已还原为服务端当前值'));
  }
}

/* ----------------------------- 头像上传 ----------------------------- */

const uploading = ref(false);
async function onAvatarUpload(options: UploadRequestOptions) {
  uploading.value = true;
  try {
    const fd = new FormData();
    // 魔方上传契约：字段名固定 file（见 FormDialog 的 upload 说明）
    fd.append('file', options.file);
    const resp = await http.post('/Admin/User/UploadFile', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    const env = resp?.data ?? {};
    if (env.code !== 0) throw new Error(env.message || '上传失败');
    const d = env.data;
    const url = typeof d === 'string' ? d : String(pick(d, 'url', 'Url', 'filePath', 'FilePath', 'path', 'Path') ?? '');
    if (!url) throw new Error(t('上传成功但未返回地址'));
    form.avatar = url;
    ElMessage.success(t('头像已上传，保存后生效'));
    options.onSuccess?.(env);
  } catch (e: any) {
    ElMessage.error(e?.message || '头像上传失败');
    options.onError?.(e);
  } finally {
    uploading.value = false;
  }
}

/* ----------------------------- 修改密码（G-02） ----------------------------- */

const pwd = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' });
const pwdSaving = ref(false);
const requireOldPass = computed(() => !form.ssoName);

async function changePassword() {
  if (!pwd.newPassword || !pwd.confirmPassword) {
    ElMessage.warning(t('请填写新密码与确认密码'));
    return;
  }
  if (pwd.newPassword !== pwd.confirmPassword) {
    ElMessage.warning(t('两次输入的新密码不一致'));
    return;
  }
  if (requireOldPass.value && !pwd.oldPassword) {
    ElMessage.warning(t('请填写当前密码'));
    return;
  }
  pwdSaving.value = true;
  try {
    let challengeId = '';
    let newPassword: string = pwd.newPassword;
    // 后端要求挑战响应时先取公钥加密（与登录同一实现，见 api/crypto.ts）
    try {
      const cfg = await auth.getLoginConfig();
      if (cfg?.security?.challengeRequired) {
        const ch = await auth.getChallenge();
        if (ch?.publicKey) {
          const enc = await encryptPassword(pwd.newPassword, ch.publicKey);
          if (enc) {
            newPassword = enc;
            challengeId = ch.challengeId;
          }
        }
      }
    } catch {
      /* 取不到配置就按明文提交（后端 AllowPlainPassword 时可用） */
    }
    const env = await postApi<any>('/Admin/User/ChangePassword', {
      oldPassword: pwd.oldPassword,
      newPassword,
      confirmPassword: newPassword,
      challengeId,
    });
    if (env.code !== 0) throw new Error(env.message || '修改失败');
    ElMessage.success(t('密码已修改'));
    pwd.oldPassword = '';
    pwd.newPassword = '';
    pwd.confirmPassword = '';
  } catch (e: any) {
    ElMessage.error(e?.message || '修改密码失败');
  } finally {
    pwdSaving.value = false;
  }
}

/* ----------------------------- 两步验证（G-03） ----------------------------- */

const mfaAvailable = ref(false);
const mfa = reactive<{ enabled: boolean; loading: boolean; setup: any; code: string }>({
  enabled: false,
  loading: false,
  setup: null,
  code: '',
});

const mfaSetupQr = computed(() => {
  const d = mfa.setup ?? {};
  const raw = pick(d, 'qrCode', 'QrCode', 'qr', 'Qr');
  if (!raw) return '';
  return String(raw).startsWith('data:') ? String(raw) : 'data:image/png;base64,' + String(raw);
});
const mfaSetupKey = computed(() => String(pick(mfa.setup ?? {}, 'key', 'Key', 'secret', 'Secret', 'manualKey') ?? ''));

async function loadMfa() {
  mfa.loading = true;
  try {
    const env = await getRaw<any>('/Mfa/Status');
    if (env.code === 0) {
      const d = env.data ?? {};
      mfa.enabled = pick(d, 'enabled', 'Enabled', 'isEnabled', 'IsEnabled') === true;
    }
  } catch {
    // MFA 未启用/端点不可达：静默保持关闭态，不阻断页面
  } finally {
    mfa.loading = false;
  }
}

async function setupMfa() {
  mfa.loading = true;
  try {
    const env = await getRaw<any>('/Mfa/Setup');
    if (env.code !== 0) throw new Error(env.message || '获取验证器信息失败');
    mfa.setup = env.data ?? null;
    mfa.code = '';
  } catch (e: any) {
    ElMessage.error(e?.message || '获取验证器信息失败');
  } finally {
    mfa.loading = false;
  }
}

async function activateMfa() {
  if (!mfa.code) {
    ElMessage.warning(t('请输入验证器上的 6 位验证码'));
    return;
  }
  mfa.loading = true;
  try {
    const env = await postRaw<any>('/Mfa/Activate', { code: mfa.code });
    if (env.code !== 0) throw new Error(env.message || '启用失败');
    ElMessage.success(t('两步验证已启用'));
    mfa.setup = null;
    await loadMfa();
  } catch (e: any) {
    ElMessage.error(e?.message || '启用失败');
  } finally {
    mfa.loading = false;
  }
}

async function disableMfa() {
  mfa.loading = true;
  try {
    const env = await postRaw<any>('/Mfa/Disable', { code: mfa.code || '' });
    if (env.code !== 0) throw new Error(env.message || '关闭失败');
    ElMessage.success(t('两步验证已关闭'));
    await loadMfa();
  } catch (e: any) {
    ElMessage.error(e?.message || '关闭失败');
  } finally {
    mfa.loading = false;
  }
}

/* ----------------------------- 第三方授权（G-02） ----------------------------- */

const binds = ref<any[]>([]);
const bindsLoading = ref(false);
const bindsError = ref('');

async function loadBinds() {
  bindsLoading.value = true;
  bindsError.value = '';
  try {
    // ★ 实测：GET User/Binds() 是第三方授权的权威端点（不是 UserConnect 实体表）
    const env = await getApi<any>('/Admin/User/Binds');
    const d = env.data;
    binds.value = Array.isArray(d) ? d : [];
  } catch (e: any) {
    binds.value = [];
    bindsError.value = `第三方绑定端点不可用：${e?.message ?? '未知原因'}（GET /Admin/User/Binds）`;
  } finally {
    bindsLoading.value = false;
  }
}

async function unbind(row: any) {
  // 解绑以 Sso 的 id 为准（Binds 返回项通常带 id / name / provider）
  const id = row?.id ?? row?.ID ?? row?.name ?? row?.Name;
  if (id == null) return;
  const label = String(row?.nickName ?? row?.NickName ?? row?.name ?? row?.Name ?? '该账号');
  try {
    await ElMessageBox.confirm(`确定解绑「${label}」？解绑后将无法用该账号登录。`, '解绑确认', {
      type: 'warning',
      confirmButtonText: '解绑',
      cancelButtonText: '取消',
      confirmButtonClass: 'el-button--danger',
    });
  } catch {
    return;
  }
  try {
    // ★ 实测：GET Sso/UnBind(String id) —— 解绑是 GET，不是 POST
    const env = await getRaw<any>('/Sso/UnBind', { id });
    if (env.code !== 0) throw new Error(env.message || '解绑失败');
    ElMessage.success(t('已解绑'));
    await loadBinds();
  } catch (e: any) {
    ElMessage.error(e?.message || '解绑失败');
  }
}

/* ----------------------------- 导出个人数据 ----------------------------- */

function exportMyData() {
  // API_BASE 已含 /api；User/ExportFile(String format) 实测存在（个人信息可携带权）
  const q = new URLSearchParams({ format: 'json' });
  window.open(`${API_BASE}/Admin/User/ExportFile?${q.toString()}`, '_blank');
}

/* ----------------------------- 分区切换按需加载 ----------------------------- */

function onTabChange(key: string | number) {
  if (key === 'binds') loadBinds();
  if (key === 'password' && mfaAvailable.value) loadMfa();
}

onMounted(async () => {
  await loadInfo();
  // MFA 是否对用户开放以 LoginConfig 为准
  try {
    const cfg = await auth.getLoginConfig();
    mfaAvailable.value = cfg?.security?.mfaAvailable === true;
  } catch {
    mfaAvailable.value = false;
  }
});
</script>

<style scoped>
.account-page {
  max-width: 960px;
}
.account-head__body {
  display: flex;
  align-items: center;
  gap: 16px;
}
.account-head__avatar {
  font-size: 22px;
  font-weight: 600;
  color: var(--el-color-primary-dark-2);
  background: var(--el-color-primary-light-8);
}
.account-head__meta {
  flex: 1;
  min-width: 0;
}
.account-head__meta h2 {
  margin: 0 0 6px;
  font-size: 18px;
}
.account-head__roles {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.account-head__stats {
  display: flex;
  gap: 28px;
}
.account-head__stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.account-head__stat-value {
  max-width: 160px;
  overflow: hidden;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.account-head__stat-label {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
.account-form {
  max-width: 560px;
}
.acc-alert {
  margin-bottom: 16px;
}
.account-avatar {
  display: flex;
  align-items: center;
  gap: 12px;
}
.account-avatar__preview {
  width: 64px;
  height: 64px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}
.account-muted {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
.account-mfa {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.account-mfa__qr {
  width: 160px;
  height: 160px;
  padding: 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}
.account-mfa code {
  padding: 2px 6px;
  font-family: ui-monospace, Menlo, Consolas, monospace;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}
</style>
