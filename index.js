import { getContext } from '../../../extensions.js';
import { t } from '../../../i18n.js';

const EXTENSION_NAME = 'Quick Account Switcher';
const MENU_ITEM_ID = 'option_quick_account_switcher';
const PASSWORD_CACHE_KEY = 'quick-account-switcher.saved-passwords';
const RETRY_LIMIT = 20;
const RETRY_DELAY_MS = 500;

let popupBusy = false;
let isPopupOpen = false;

function getRequestHeaders(options) {
    return getContext().getRequestHeaders(options);
}

function getPopupApi() {
    const { Popup, POPUP_RESULT, POPUP_TYPE } = getContext();
    return { Popup, POPUP_RESULT, POPUP_TYPE };
}

function getSavedPasswords() {
    try {
        const raw = sessionStorage.getItem(PASSWORD_CACHE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function hasSavedPassword(handle) {
    return Boolean(getSavedPasswords()[handle]);
}

function savePassword(handle, password) {
    const passwordMap = getSavedPasswords();
    passwordMap[handle] = password;
    sessionStorage.setItem(PASSWORD_CACHE_KEY, JSON.stringify(passwordMap));
}

function clearSavedPassword(handle) {
    const passwordMap = getSavedPasswords();
    delete passwordMap[handle];

    if (Object.keys(passwordMap).length === 0) {
        sessionStorage.removeItem(PASSWORD_CACHE_KEY);
        return;
    }

    sessionStorage.setItem(PASSWORD_CACHE_KEY, JSON.stringify(passwordMap));
}

function clearAllSavedPasswords() {
    sessionStorage.removeItem(PASSWORD_CACHE_KEY);
}

async function fetchCurrentUser() {
    const response = await fetch('/api/users/me', {
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (!response.ok) {
        throw new Error('Could not determine the current account.');
    }

    return response.json();
}

async function fetchUsers() {
    const response = await fetch('/api/users/list', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (response.status === 204) {
        return [];
    }

    if (!response.ok) {
        throw new Error('Could not load the account list.');
    }

    return response.json();
}

async function switchToUser(handle, password) {
    const response = await fetch('/api/users/login', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({ handle, password }),
    });

    if (!response.ok) {
        let errorMessage = 'Failed to switch accounts.';

        try {
            const errorData = await response.json();
            errorMessage = errorData?.error || errorMessage;
        } catch {
            // Ignore JSON parse failures and keep the fallback message.
        }

        throw new Error(errorMessage);
    }
}

function isAccountsEnabled() {
    const logoutButton = document.getElementById('logout_button');
    if (!(logoutButton instanceof HTMLElement)) {
        return false;
    }

    return getComputedStyle(logoutButton).display !== 'none';
}

function sortUsers(users, currentHandle) {
    return [...users].sort((left, right) => {
        const leftCurrent = left.handle === currentHandle;
        const rightCurrent = right.handle === currentHandle;

        if (leftCurrent !== rightCurrent) {
            return leftCurrent ? -1 : 1;
        }

        return String(left.name || '').localeCompare(String(right.name || ''), undefined, {
            numeric: true,
            sensitivity: 'base',
        }) || String(left.handle || '').localeCompare(String(right.handle || ''), undefined, {
            numeric: true,
            sensitivity: 'base',
        });
    });
}

function setStatus(statusElement, message = '', mode = '') {
    if (!(statusElement instanceof HTMLElement)) {
        return;
    }

    statusElement.textContent = message;
    if (mode) {
        statusElement.dataset.mode = mode;
    } else {
        delete statusElement.dataset.mode;
    }
}

function setPopupBusy(root, busy) {
    popupBusy = busy;
    root.dataset.busy = String(busy);

    root.querySelectorAll('button').forEach(button => {
        button.disabled = busy;
    });
}

function createBadge(text, className = '') {
    const badge = document.createElement('span');
    badge.className = `quick-account-switcher-badge${className ? ` ${className}` : ''}`;
    badge.textContent = text;
    return badge;
}

function buildAccountCard(user, onSelect) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quick-account-switcher-card menu_button';
    button.dataset.handle = user.handle;

    const avatar = document.createElement('img');
    avatar.className = 'quick-account-switcher-avatar';
    avatar.src = user.avatar;
    avatar.alt = `${user.name} avatar`;

    const details = document.createElement('div');
    details.className = 'quick-account-switcher-details';

    const name = document.createElement('div');
    name.className = 'quick-account-switcher-name';
    name.textContent = user.name || user.handle;

    const handle = document.createElement('div');
    handle.className = 'quick-account-switcher-handle';
    handle.textContent = user.handle;

    const badges = document.createElement('div');
    badges.className = 'quick-account-switcher-badges';

    if (user.password) {
        badges.appendChild(createBadge(t`Protected`, 'is-protected'));
    }

    if (hasSavedPassword(user.handle)) {
        badges.appendChild(createBadge(t`Saved for tab`, 'is-saved'));
    }

    details.append(name, handle);
    if (badges.childElementCount > 0) {
        details.appendChild(badges);
    }

    button.append(avatar, details);
    button.addEventListener('click', () => onSelect(user));
    return button;
}

function buildCurrentAccountSummary(currentUser, switchableCount) {
    const container = document.createElement('div');
    container.className = 'quick-account-switcher-current';

    const copy = document.createElement('p');
    copy.className = 'quick-account-switcher-copy';
    copy.textContent = `Current account: ${currentUser.name || currentUser.handle}. ${switchableCount} switchable account${switchableCount === 1 ? '' : 's'} loaded.`;

    const card = document.createElement('div');
    card.className = 'quick-account-switcher-current-card';

    const avatar = document.createElement('img');
    avatar.className = 'quick-account-switcher-avatar';
    avatar.src = currentUser.avatar;
    avatar.alt = `${currentUser.name} avatar`;

    const details = document.createElement('div');
    details.className = 'quick-account-switcher-details';

    const name = document.createElement('div');
    name.className = 'quick-account-switcher-name';
    name.textContent = currentUser.name || currentUser.handle;

    const handle = document.createElement('div');
    handle.className = 'quick-account-switcher-handle';
    handle.textContent = currentUser.handle;

    const badges = document.createElement('div');
    badges.className = 'quick-account-switcher-badges';
    badges.appendChild(createBadge(t`Current`, 'is-current'));

    if (currentUser.password) {
        badges.appendChild(createBadge(t`Protected`, 'is-protected'));
    }

    details.append(name, handle, badges);
    card.append(avatar, details);
    container.append(copy, card);

    return container;
}

function buildPasswordPrompt(user) {
    const container = document.createElement('div');
    container.className = 'quick-account-switcher-password';

    const accountCard = document.createElement('div');
    accountCard.className = 'quick-account-switcher-password-card';

    const avatar = document.createElement('img');
    avatar.className = 'quick-account-switcher-avatar';
    avatar.src = user.avatar;
    avatar.alt = `${user.name} avatar`;

    const details = document.createElement('div');
    details.className = 'quick-account-switcher-details';

    const name = document.createElement('div');
    name.className = 'quick-account-switcher-name';
    name.textContent = user.name || user.handle;

    const handle = document.createElement('div');
    handle.className = 'quick-account-switcher-handle';
    handle.textContent = user.handle;

    details.append(name, handle);
    accountCard.append(avatar, details);

    const description = document.createElement('p');
    description.className = 'quick-account-switcher-copy';
    description.textContent = 'Enter this account password to switch without logging out first.';

    const label = document.createElement('label');
    label.className = 'quick-account-switcher-password-label';
    label.textContent = t`Password`;

    const input = document.createElement('input');
    input.className = 'text_pole quick-account-switcher-password-input';
    input.type = 'password';
    input.autocomplete = 'current-password';
    input.placeholder = t`Password`;

    label.appendChild(input);

    const rememberLabel = document.createElement('label');
    rememberLabel.className = 'checkbox_label';

    const rememberCheckbox = document.createElement('input');
    rememberCheckbox.type = 'checkbox';
    rememberCheckbox.checked = hasSavedPassword(user.handle);

    const rememberText = document.createElement('span');
    rememberText.textContent = 'Remember until this tab closes';

    rememberLabel.append(rememberCheckbox, rememberText);

    container.append(accountCard, description, label, rememberLabel);

    return { container, input, rememberCheckbox };
}

async function requestPassword(user) {
    const { Popup, POPUP_RESULT, POPUP_TYPE } = getPopupApi();
    const { container, input, rememberCheckbox } = buildPasswordPrompt(user);
    const popup = new Popup(container, POPUP_TYPE.CONFIRM, '', {
        okButton: t`Switch`,
        cancelButton: t`Cancel`,
        onOpen: () => input.focus(),
    });

    const result = await popup.show();

    if (result !== POPUP_RESULT.AFFIRMATIVE) {
        return null;
    }

    const password = input.value;
    if (!password) {
        toastr.warning('Enter a password to switch into this account.', EXTENSION_NAME);
        return requestPassword(user);
    }

    return {
        password,
        remember: rememberCheckbox.checked,
    };
}

function refreshBadges(listElement, onSelect) {
    if (!(listElement instanceof HTMLElement)) {
        return;
    }

    const users = Array.isArray(listElement.quickAccountUsers) ? listElement.quickAccountUsers : [];
    listElement.innerHTML = '';
    users.forEach(user => listElement.appendChild(buildAccountCard(user, onSelect)));
}

async function attemptSwitch(user, statusElement, listElement, popup) {
    if (popupBusy) {
        return;
    }

    let password = user.password ? getSavedPasswords()[user.handle] || '' : '';
    let remember = Boolean(password);
    let usedSavedPassword = Boolean(password);

    while (true) {
        if (user.password && !password) {
            const passwordResult = await requestPassword(user);

            if (!passwordResult) {
                setStatus(statusElement, '');
                return;
            }

            password = passwordResult.password;
            remember = passwordResult.remember;
            usedSavedPassword = false;
        }

        setPopupBusy(popup.content, true);
        setStatus(statusElement, `Switching to ${user.name || user.handle}...`, 'info');

        try {
            await switchToUser(user.handle, password);

            if (user.password) {
                if (remember) {
                    savePassword(user.handle, password);
                } else {
                    clearSavedPassword(user.handle);
                }
            }

            setStatus(statusElement, `${user.name || user.handle} is now active. Reloading...`, 'success');
            await popup.complete(getPopupApi().POPUP_RESULT.AFFIRMATIVE);
            window.location.reload();
            return;
        } catch (error) {
            setPopupBusy(popup.content, false);
            setStatus(statusElement, error.message, 'error');

            if (user.password && usedSavedPassword) {
                clearSavedPassword(user.handle);
                refreshBadges(listElement, selectedUser => attemptSwitch(selectedUser, statusElement, listElement, popup));
                toastr.warning('Saved password was rejected, so it was cleared for this tab.', EXTENSION_NAME);
                password = '';
                remember = false;
                usedSavedPassword = false;
                continue;
            }

            if (!user.password) {
                toastr.error(error.message, EXTENSION_NAME);
                return;
            }

            toastr.error(error.message, EXTENSION_NAME);
            password = '';
        }
    }
}

async function openSwitcherPopup() {
    const { Popup, POPUP_TYPE } = getPopupApi();

    if (popupBusy || isPopupOpen) {
        return;
    }

    isPopupOpen = true;

    try {
        const [currentUser, users] = await Promise.all([fetchCurrentUser(), fetchUsers()]);
        const currentHandle = currentUser.handle;
        const sortedUsers = sortUsers(users, currentHandle);
        const availableUsers = sortedUsers.filter(user => user.handle !== currentHandle);

        const content = document.createElement('div');
        content.className = 'quick-account-switcher-popup';
        content.dataset.currentHandle = currentHandle;

        const summary = buildCurrentAccountSummary(currentUser, availableUsers.length);

        const intro = document.createElement('p');
        intro.className = 'quick-account-switcher-copy';
        intro.innerHTML = 'Pick another account to switch immediately. Protected accounts can optionally be remembered in <code>sessionStorage</code> until this tab closes.';

        const list = document.createElement('div');
        list.className = 'quick-account-switcher-list';
        list.quickAccountUsers = availableUsers;

        const status = document.createElement('div');
        status.className = 'quick-account-switcher-status';

        const footer = document.createElement('div');
        footer.className = 'quick-account-switcher-footer';

        const forgetButton = document.createElement('button');
        forgetButton.type = 'button';
        forgetButton.className = 'menu_button';
        forgetButton.textContent = t`Forget saved passwords`;
        forgetButton.disabled = Object.keys(getSavedPasswords()).length === 0;
        forgetButton.addEventListener('click', () => {
            clearAllSavedPasswords();
            forgetButton.disabled = true;
            refreshBadges(list, user => attemptSwitch(user, status, list, popup));
            setStatus(status, 'Saved passwords for this tab were cleared.', 'info');
        });

        footer.append(forgetButton, status);

        let popup;
        if (availableUsers.length === 0) {
            const emptyState = document.createElement('p');
            emptyState.className = 'quick-account-switcher-empty';
            emptyState.textContent = 'No other enabled accounts were found.';
            list.appendChild(emptyState);
        } else {
            availableUsers.forEach(user => {
                list.appendChild(buildAccountCard(user, selectedUser => attemptSwitch(selectedUser, status, list, popup)));
            });
        }

        content.append(summary, intro, list, footer);

        popup = new Popup(content, POPUP_TYPE.TEXT, '', {
            okButton: false,
            cancelButton: t`Close`,
            wider: true,
            leftAlign: true,
            allowVerticalScrolling: true,
            onOpen: popupInstance => {
                popupInstance.body.scrollLeft = 0;
                popupInstance.content.scrollLeft = 0;
            },
        });

        await popup.show();
    } finally {
        isPopupOpen = false;
        popupBusy = false;
    }
}

function closeOptionsMenu() {
    const optionsMenu = document.getElementById('options');

    if (optionsMenu instanceof HTMLElement) {
        optionsMenu.style.display = 'none';
    }
}

function buildMenuItem() {
    const item = document.createElement('a');
    item.id = MENU_ITEM_ID;
    item.className = 'quick-account-switcher-button quick-account-switcher-menu-item';
    item.title = 'Switch to another account without opening the settings panel';
    item.innerHTML = `
        <i class="fa-lg fa-solid fa-right-left"></i>
        <span>${t`Switch Account`}</span>
    `;
    item.addEventListener('click', async (event) => {
        event.preventDefault();
        closeOptionsMenu();

        try {
            await openSwitcherPopup();
        } catch (error) {
            console.error(`[${EXTENSION_NAME}]`, error);
            toastr.error(error.message || 'Failed to open the account switcher.', EXTENSION_NAME);
        }
    });
    return item;
}

function installMenuItem() {
    if (!isAccountsEnabled()) {
        return false;
    }

    if (document.getElementById(MENU_ITEM_ID)) {
        return true;
    }

    const optionsContent = document.querySelector('#options .options-content');

    if (!(optionsContent instanceof HTMLElement)) {
        return false;
    }

    const settingsItem = document.getElementById('option_settings');
    const menuItem = buildMenuItem();

    if (settingsItem?.parentElement === optionsContent) {
        settingsItem.insertAdjacentElement('afterend', menuItem);
    } else {
        optionsContent.prepend(menuItem);
    }

    return true;
}

function installMenuItemWithRetry(attempt = 0) {
    if (installMenuItem() || attempt >= RETRY_LIMIT) {
        return;
    }

    window.setTimeout(() => installMenuItemWithRetry(attempt + 1), RETRY_DELAY_MS);
}

(function init() {
    const { eventSource, event_types } = getContext();

    installMenuItemWithRetry();
    eventSource.once(event_types.APP_READY, () => installMenuItemWithRetry());
})();
