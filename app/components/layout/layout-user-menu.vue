<script setup lang="ts">
import { PLANS } from '#shared/utils/plans'
import {
  DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from 'reka-ui'

const session = useSessionStore()
const ui = useUiStore()
const route = useRoute()
const { signOut } = useAuth()
const { isAdmin } = useMe()
const showAdmin = computed(() => isAdmin.value)
const { sub } = useSubscription()
const planName = computed(() => (sub.value.plan ? PLANS[sub.value.plan].name : ''))
const planBadge = computed(() => planName.value.replace('Kelana ', ''))

const localePath = useLocalePath()
const { locale } = useI18n()
const switchLocalePath = useSwitchLocalePath()

// mobile nav (on desktop these live in the top bar)
const nav = [
  { key: 'home', to: '/beranda' },
  { key: 'guides', to: '/kurasi' },
  { key: 'templates', to: '/rute' },
  { key: 'archive', to: '/arsip' },
]
const isActive = (to: string) => {
  const p = localePath(to)
  return route.path === p || route.path.startsWith(p + '/')
}
async function newTrip() {
  if (!isActive('/beranda')) await navigateTo(localePath('/beranda'))
  ui.showNewTrip = true
}
function setLocale(code: 'id' | 'en') {
  if (code !== locale.value) navigateTo(switchLocalePath(code))
}

async function logout() {
  await signOut()
  navigateTo(localePath('/masuk'))
}

// phones: the avatar opens a bottom sheet with the same items
const phone = usePhone()
const sheet = ref(false)
function go(fn: () => unknown) { sheet.value = false; fn() }
const navIcon: Record<string, string> = { home: 'i-lucide-house', guides: 'i-lucide-compass', templates: 'i-lucide-book-open', archive: 'i-lucide-archive' }
</script>

<template>
  <template v-if="phone">
    <button
      type="button"
      class="relative w-9 h-9 rounded-full bg-sand-100 flex items-center justify-center text-[14px] font-700 text-ink-2 shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
      :class="sheet ? 'ring-2 ring-teal-600' : ''"
      :aria-label="`${$t('menu.account')}: ${session.name}`"
      aria-haspopup="dialog"
      @click="sheet = true"
    >
      {{ session.initials }}
      <span v-if="planBadge" class="absolute -bottom-[5px] left-1/2 -translate-x-1/2 rounded-pill bg-teal-600 text-white px-[5px] py-[2px] text-[9.5px] font-800 leading-none">{{ planBadge }}</span>
    </button>
    <CoreDialog v-model:open="sheet" side="center" top :title="session.name || $t('menu.account')">
      <div class="flex items-center gap-2 flex-wrap -mt-1 mb-3">
        <span class="text-[13px] text-muted truncate">{{ session.email }}</span>
        <span v-if="planName" class="rounded-pill bg-teal-100 text-teal-700 px-[9px] py-[3px] text-[12px] font-700">{{ planName }}</span>
      </div>
      <CoreButton variant="primary" class="w-full mb-3" @click="go(newTrip)">
        <i class="i-lucide-plus" aria-hidden="true" /> {{ $t('nav.newTrip') }}
      </CoreButton>
      <div class="flex flex-col gap-[2px] -mx-2">
        <CoreSheetItem v-for="n in nav" :key="n.to" :icon="navIcon[n.key]" :active="isActive(n.to)" @click="go(() => navigateTo(localePath(n.to)))">{{ $t('nav.' + n.key) }}</CoreSheetItem>
        <div class="h-px bg-sand-line my-2 mx-3" />
        <CoreSheetItem icon="i-lucide-bookmark" :active="isActive('/tersimpan')" @click="go(() => navigateTo(localePath('/tersimpan')))">Tersimpan</CoreSheetItem>
        <CoreSheetItem icon="i-lucide-crown" :active="isActive('/langganan/saya')" @click="go(() => navigateTo(localePath('/langganan/saya')))">{{ $t('menu.subscription') }}</CoreSheetItem>
        <CoreSheetItem icon="i-lucide-user-round" :active="isActive('/akun')" @click="go(() => navigateTo(localePath('/akun')))">{{ $t('menu.account') }}</CoreSheetItem>
        <CoreSheetItem icon="i-lucide-signpost" :active="isActive('/panduan')" @click="go(() => navigateTo(localePath('/panduan')))">{{ $t('guide.help') }}</CoreSheetItem>
        <CoreSheetItem v-if="showAdmin" icon="i-lucide-shield" :active="isActive('/admin')" @click="go(() => navigateTo(localePath('/admin')))">{{ $t('menu.admin') }}</CoreSheetItem>
      </div>
      <div class="mt-3 px-1">
        <div class="text-[12px] text-muted font-700 mb-[6px]">{{ $t('menu.language') }}</div>
        <div class="flex items-center gap-[3px] bg-sand-100 rounded-pill p-[3px]">
          <button
            type="button"
            class="flex-1 flex items-center justify-center gap-[6px] rounded-pill px-[9px] py-[9px] text-[13px] font-700 transition-colors"
            :class="locale === 'id' ? 'bg-white text-ink shadow-[0_1px_3px_rgba(16,38,43,.14)]' : 'text-muted'"
            :aria-pressed="locale === 'id'"
            @click="go(() => setLocale('id'))"
          >
            <i class="i-circle-flags-id text-[16px]" aria-hidden="true" /> ID
          </button>
          <button
            type="button"
            class="flex-1 flex items-center justify-center gap-[6px] rounded-pill px-[9px] py-[9px] text-[13px] font-700 transition-colors"
            :class="locale === 'en' ? 'bg-white text-ink shadow-[0_1px_3px_rgba(16,38,43,.14)]' : 'text-muted'"
            :aria-pressed="locale === 'en'"
            @click="go(() => setLocale('en'))"
          >
            <i class="i-circle-flags-us text-[16px]" aria-hidden="true" /> EN
          </button>
        </div>
      </div>
      <div class="h-px bg-sand-line my-3" />
      <div class="-mx-2"><CoreSheetItem icon="i-lucide-log-out" danger @click="go(logout)">{{ $t('menu.logout') }}</CoreSheetItem></div>
    </CoreDialog>
  </template>
  <DropdownMenuRoot v-else>
    <DropdownMenuTrigger
      class="relative w-9 h-9 rounded-full bg-sand-100 hover:bg-sand-line flex items-center justify-center text-[14px] font-700 text-ink-2 transition-colors shrink-0 outline-none data-[state=open]:ring-2 data-[state=open]:ring-teal-600"
      :title="session.name"
    >
      {{ session.initials }}
      <span v-if="planBadge" class="absolute -bottom-[5px] left-1/2 -translate-x-1/2 rounded-pill bg-teal-600 text-white px-[5px] py-[2px] text-[9.5px] font-800 leading-none">{{ planBadge }}</span>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="end"
        :side-offset="8"
        class="z-[80] min-w-[220px] bg-white border border-sand-line2 rounded-card shadow-drop p-[6px]"
      >
        <DropdownMenuLabel class="px-[10px] py-[8px]">
          <div class="text-[14px] font-700 text-ink truncate">{{ session.name }}</div>
          <div class="text-[12px] text-muted truncate">{{ session.email }}</div>
          <span v-if="planName" class="inline-block mt-[6px] rounded-pill bg-teal-100 text-teal-700 px-[9px] py-[3px] text-[12px] font-700">{{ planName }}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator class="h-px bg-sand-line my-[5px]" />

        <!-- mobile-only: primary nav + new trip (lives in the top bar on desktop) -->
        <div class="lg:hidden">
          <DropdownMenuItem
            class="flex items-center gap-2 px-[10px] py-[9px] rounded-[9px] text-[14px] font-700 text-white bg-primary cursor-pointer outline-none data-[highlighted]:bg-primary-hover mb-[2px]"
            @select="newTrip"
          >
            <i class="i-lucide-plus text-[16px]" /> {{ $t('nav.newTrip') }}
          </DropdownMenuItem>
          <DropdownMenuItem
            v-for="n in nav"
            :key="n.to"
            class="flex items-center justify-between px-[10px] py-[9px] rounded-[9px] text-[14px] cursor-pointer outline-none data-[highlighted]:bg-sand-100"
            :class="isActive(n.to) ? 'text-teal-700 font-700' : 'text-ink'"
            @select="navigateTo(localePath(n.to))"
          >
            {{ $t('nav.' + n.key) }}
            <i v-if="isActive(n.to)" class="i-lucide-check text-[16px] text-teal-600" />
          </DropdownMenuItem>
          <DropdownMenuSeparator class="h-px bg-sand-line my-[5px]" />
        </div>

        <DropdownMenuItem
          class="flex items-center gap-2 px-[10px] py-[9px] rounded-[9px] text-[14px] text-ink cursor-pointer outline-none data-[highlighted]:bg-sand-100"
          @select="navigateTo(localePath('/tersimpan'))"
        >
          <i class="i-lucide-bookmark text-[16px] text-teal-600" /> Tersimpan
        </DropdownMenuItem>
        <DropdownMenuItem
          class="flex items-center gap-2 px-[10px] py-[9px] rounded-[9px] text-[14px] text-ink cursor-pointer outline-none data-[highlighted]:bg-sand-100"
          @select="navigateTo(localePath('/langganan/saya'))"
        >
          <i class="i-lucide-crown text-[16px] text-teal-600" /> {{ $t('menu.subscription') }}
        </DropdownMenuItem>
        <DropdownMenuItem
          class="flex items-center gap-2 px-[10px] py-[9px] rounded-[9px] text-[14px] text-ink cursor-pointer outline-none data-[highlighted]:bg-sand-100"
          @select="navigateTo(localePath('/akun'))"
        >
          <i class="i-lucide-user-round text-[16px] text-teal-600" /> {{ $t('menu.account') }}
        </DropdownMenuItem>
        <DropdownMenuItem
          class="flex items-center gap-2 px-[10px] py-[9px] rounded-[9px] text-[14px] text-ink cursor-pointer outline-none data-[highlighted]:bg-sand-100"
          @select="navigateTo(localePath('/panduan'))"
        >
          <i class="i-lucide-signpost text-[16px] text-teal-600" /> {{ $t('guide.help') }}
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="showAdmin"
          class="flex items-center gap-2 px-[10px] py-[9px] rounded-[9px] text-[14px] text-ink cursor-pointer outline-none data-[highlighted]:bg-sand-100"
          @select="navigateTo(localePath('/admin'))"
        >
          <i class="i-lucide-shield text-[16px] text-teal-600" /> {{ $t('menu.admin') }}
        </DropdownMenuItem>
        <!-- mobile-only: language -->
        <div class="lg:hidden px-[10px] py-[8px]">
          <div class="text-[12px] text-muted font-600 mb-[6px]">{{ $t('menu.language') }}</div>
          <div class="flex items-center gap-[3px] bg-sand-100 rounded-pill p-[3px]">
            <button
              class="flex-1 flex items-center justify-center gap-[6px] rounded-pill px-[9px] py-[7px] text-[12px] font-700 transition-colors"
              :class="locale === 'id' ? 'bg-white text-ink shadow-[0_1px_3px_rgba(16,38,43,.14)]' : 'text-muted'"
              @click="setLocale('id')"
            >
              <i class="i-circle-flags-id text-[16px]" /> ID
            </button>
            <button
              class="flex-1 flex items-center justify-center gap-[6px] rounded-pill px-[9px] py-[7px] text-[12px] font-700 transition-colors"
              :class="locale === 'en' ? 'bg-white text-ink shadow-[0_1px_3px_rgba(16,38,43,.14)]' : 'text-muted'"
              @click="setLocale('en')"
            >
              <i class="i-circle-flags-us text-[16px]" /> EN
            </button>
          </div>
        </div>
        <DropdownMenuSeparator class="lg:hidden h-px bg-sand-line my-[5px]" />

        <DropdownMenuItem
          class="flex items-center gap-2 px-[10px] py-[9px] rounded-[9px] text-[14px] text-warn-fg cursor-pointer outline-none data-[highlighted]:bg-warn-bg"
          @select="logout"
        >
          <i class="i-lucide-log-out text-[16px]" /> {{ $t('menu.logout') }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
