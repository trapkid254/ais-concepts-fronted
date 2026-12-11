// ===== portal-script.js =====

function getPortalLoginPath() {
    var path = window.location.pathname || '';
    if (path.indexOf('/admin/') !== -1) return '/admin/login/';
    if (path.indexOf('/employee/') !== -1) return '/employee/login/';
    if (path.indexOf('/foreman/') !== -1) return '/foreman/login/';
    if (path.indexOf('/client/') !== -1) return '/client/login/';
    return '/client/login/';
}

var __portalCache = {};

function getStored(key, fallback) {
    if (__portalCache[key] !== undefined) return __portalCache[key];
    return fallback;
}

function setStored(key, value) {
    __portalCache[key] = value;
    syncPortalKey(key, value);
}

function syncPortalKey(key, value) {
    var token = sessionStorage.getItem('authToken');
    if (!token) return;
    var API_BASE = window.API_BASE || '';
    if (!syncPortalKey._timers) syncPortalKey._timers = {};
    clearTimeout(syncPortalKey._timers[key]);
    syncPortalKey._timers[key] = setTimeout(function () {
        fetch(API_BASE + '/api/portal/key/' + encodeURIComponent(key), {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + token
            },
            body: JSON.stringify(value)
        }).catch(function () {});
    }, 200);
}

async function refreshNotificationsBadge() {
    var API_BASE = window.API_BASE || '';
    var token = sessionStorage.getItem('authToken');
    if (!token) return;
    var path = window.location.pathname || '';
    try {
        var r = await fetch(API_BASE + '/api/notifications', {
            headers: { Authorization: 'Bearer ' + token }
        });
        if (!r.ok) return;
        var data = await r.json();
        var unread = data.unreadCount || 0;
        if (path.indexOf('/admin/') !== -1) {
            try {
                var pr = await fetch(API_BASE + '/api/admin/pending-users', {
                    headers: { Authorization: 'Bearer ' + token }
                });
                if (pr.ok) {
                    var pending = await pr.json();
                    unread += (pending && pending.length) || 0;
                }
            } catch (e2) {}
        }
        var countEl =
            path.indexOf('/client/') !== -1
                ? document.getElementById('clientNotificationCount')
                : path.indexOf('/employee/') !== -1
                  ? document.getElementById('employeeNotificationCount')
                  : document.getElementById('adminNotificationCount');
        if (countEl) {
            if (unread > 0) {
                countEl.textContent = unread > 99 ? '99+' : String(unread);
                countEl.style.display = 'inline-block';
            } else {
                countEl.style.display = 'none';
            }
        }
    } catch (e) {}
}

async function openPortalNotificationsModal(modalId) {
    var API_BASE = window.API_BASE || '';
    var token = sessionStorage.getItem('authToken');
    var modal = document.getElementById(modalId);
    if (!modal) return;
    var listEl = modal.querySelector('.portal-notifications-list');
    if (!listEl) return;
    listEl.innerHTML = '<p class="empty-state">Loading\u2026</p>';
    try {
        var r = await fetch(API_BASE + '/api/notifications', {
            headers: { Authorization: 'Bearer ' + token }
        });
        if (!r.ok) {
            listEl.innerHTML = '<p class="empty-state">Could not load notifications.</p>';
            return;
        }
        var data = await r.json();
        var items = data.items || [];
        if (!items.length) {
            listEl.innerHTML = '<p class="empty-state">No notifications yet.</p>';
        } else {
            listEl.innerHTML = items
                .map(function (n) {
                    return (
                        '<div class="notification-item' +
                        (n.read ? '' : ' notification-unread') +
                        '"><div class="notification-title">' +
                        escapeHtml(n.title || '') +
                        '</div><div class="notification-meta">' +
                        (n.createdAt ? new Date(n.createdAt).toLocaleString() : '') +
                        '</div><div class="notification-body">' +
                        escapeHtml(n.message || '') +
                        '</div></div>'
                    );
                })
                .join('');
        }
        await fetch(API_BASE + '/api/notifications/mark-read', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + token
            },
            body: JSON.stringify({ ids: items.map(function (x) { return x.id; }) })
        });
        await refreshNotificationsBadge();
    } catch (e) {
        listEl.innerHTML = '<p class="empty-state">Error loading notifications.</p>';
    }
    modal.classList.add('open');
}

function escapeHtml(s) {
    if (s == null) return '';
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatProjectClient(client) {
    if (client == null || client === '') return '';
    if (typeof client === 'string') return client;
    if (typeof client === 'object') return client.name || client.email || '';
    return String(client);
}

function formatProjectLocation(location) {
    if (location == null || location === '') return '';
    if (typeof location === 'string') return location;
    if (typeof location === 'object') {
        return location.address || location.name || '';
    }
    return String(location);
}

function getProjectClientId(client) {
    if (!client) return '';
    if (typeof client === 'string') return client;
    return String(client._id || client.id || '');
}

function formatProjectForeman(project) {
    if (!project) return 'Not Assigned';
    if (project.assignedForeman && typeof project.assignedForeman === 'object') {
        return project.assignedForeman.name || project.assignedForeman.email || 'Not Assigned';
    }
    return project.foremanName || (typeof project.assignedForeman === 'string' ? project.assignedForeman : '') || 'Not Assigned';
}

function formatPortalMoney(n) {
    var num = parseFloat(n) || 0;
    if (num >= 1000000000) return 'KES ' + (num / 1000000000).toFixed(2) + 'B';
    if (num >= 1000000) return 'KES ' + (num / 1000000).toFixed(2) + 'M';
    if (num >= 1000) return 'KES ' + (num / 1000).toFixed(1) + 'K';
    return 'KES ' + num.toLocaleString();
}

function buildProjectDetailsHtml(project, opts) {
    opts = opts || {};
    var clientStr = formatProjectClient(project.client) || 'Not specified';
    var locStr = formatProjectLocation(project.location) || 'Not specified';
    var foremanStr = formatProjectForeman(project);
    var imgSrc = (project.images && project.images[0]) || project.image || '';
    var optimizedImgSrc = typeof ImageOptimizer !== 'undefined' && ImageOptimizer.optimizeImageUrl ? ImageOptimizer.optimizeImageUrl(imgSrc, 'GALLERY') : imgSrc;
    var html = '<div class="project-details-view">';
    if (optimizedImgSrc) {
        html += '<div class="project-details-hero"><img src="' + escapeHtml(optimizedImgSrc) + '" alt="' + escapeHtml(project.name || 'Project') + '" width="1200" height="800" loading="lazy" onerror="this.parentElement.style.display=\'none\'"></div>';
    }
    html += '<h3>' + escapeHtml(project.name || '') + '</h3>';
    if (project.description) {
        html += '<p class="project-details-desc">' + escapeHtml(project.description) + '</p>';
    }
    html += '<div class="project-info-grid">';
    if (!opts.isClientView) {
        html += '<div class="info-item"><label>Client:</label><span>' + escapeHtml(clientStr) + '</span></div>';
    }
    html += '<div class="info-item"><label>Location:</label><span>' + escapeHtml(locStr) + '</span></div>';
    if (!opts.hideForeman && !opts.isClientView) {
        html += '<div class="info-item"><label>Foreman:</label><span>' + escapeHtml(foremanStr) + '</span></div>';
    }
    if (!opts.isClientView) {
        html += '<div class="info-item"><label>Budget:</label><span>' + escapeHtml(project.budget != null ? String(project.budget) : 'Not specified') + '</span></div>';
    }
    html += '<div class="info-item"><label>Progress:</label><span>' + (project.progress || 0) + '%</span></div>' +
        '<div class="info-item"><label>Status:</label><span class="status-badge status-' + escapeHtml((project.status || 'Active').toLowerCase().replace(/\s+/g, '-')) + '">' + escapeHtml(project.status || 'Active') + '</span></div>' +
        '<div class="info-item"><label>Deadline:</label><span>' + escapeHtml(project.deadline || project.endDate || project.completionDate || 'Not specified') + '</span></div>';
    if (!opts.isClientView) {
        html += '<div class="info-item"><label>Category:</label><span>' + escapeHtml(project.category || 'Commercial') + '</span></div>';
    }
    if (project.location && typeof project.location === 'object' && project.location.latitude != null && project.location.longitude != null) {
        html += '<div class="info-item"><label>Coordinates:</label><span>' + project.location.latitude + ', ' + project.location.longitude + '</span></div>';
    }
    if (opts.isClientView) {
        var budget = parseFloat(project.budget) || 0;
        var paid = parseFloat(project.moneyPaid) || 0;
        var used = parseFloat(project.moneyUsed) || 0;
        var remaining = parseFloat(project.moneyRemaining);
        if (isNaN(remaining)) remaining = Math.max(0, budget - used);
        var owed = parseFloat(project.moneyOwed) || 0;
        html += '<div class="project-finance-details">' +
            '<h4>Financial summary</h4>' +
            '<div class="info-item"><label>Budget:</label><span>' + formatPortalMoney(budget) + '</span></div>' +
            '<div class="info-item"><label>Money Paid:</label><span>' + formatPortalMoney(paid) + '</span></div>' +
            '<div class="info-item"><label>Money Used:</label><span>' + formatPortalMoney(used) + '</span></div>' +
            '<div class="info-item"><label>Money Left:</label><span>' + formatPortalMoney(remaining) + '</span></div>' +
            '<div class="info-item"><label>Money Owed:</label><span>' + formatPortalMoney(owed) + '</span></div>' +
            '</div>';
    } else if (project.moneyPaid || project.moneyUsed || project.moneyRemaining || project.moneyOwed) {
        html += '<div class="info-item"><label>Money Paid:</label><span>' + escapeHtml(String(project.moneyPaid || '0')) + '</span></div>' +
            '<div class="info-item"><label>Money Used:</label><span>' + escapeHtml(String(project.moneyUsed || '0')) + '</span></div>' +
            '<div class="info-item"><label>Money Remaining:</label><span>' + escapeHtml(String(project.moneyRemaining || '0')) + '</span></div>' +
            '<div class="info-item"><label>Money Owed:</label><span>' + escapeHtml(String(project.moneyOwed || '0')) + '</span></div>';
    }
    html += '</div></div>';
    if (opts.showRequestFunds && project._id) {
        html += '<div style="margin-top:24px;padding-top:20px;border-top:1px solid #e2e8f0;">' +
            '<button class="btn btn-primary" onclick="openRequestFundsModal(\'' + escapeAttr(String(project._id || project.id)) + '\')" style="background:linear-gradient(135deg,#f59e0b 0%,#d97706 100%);">' +
            '<i class="fas fa-hand-holding-usd"></i> Request Funds</button></div>';
    }
    return html;
}

function navigatePortalSection(sectionId, opts) {
    var sidebarLink = document.querySelector('.sidebar-nav a[data-section="' + sectionId + '"]');
    if (sidebarLink) {
        sidebarLink.click();
    } else {
        document.querySelectorAll('.portal-section').forEach(function (sec) {
            sec.style.display = sec.id === sectionId ? '' : 'none';
        });
        document.querySelectorAll('.sidebar-nav a[data-section]').forEach(function (a) {
            a.classList.toggle('active', a.getAttribute('data-section') === sectionId);
        });
    }
    if (opts && opts.filter) {
        window._employeeProjectFilter = opts.filter;
        var tab = document.querySelector('#employeeProjectFilterTabs .filter-btn[data-filter="' + opts.filter + '"]');
        if (tab) {
            document.querySelectorAll('#employeeProjectFilterTabs .filter-btn').forEach(function (b) {
                b.classList.remove('active');
            });
            tab.classList.add('active');
        }
        var clientTab = document.querySelector('#clientProjectFilterTabs .filter-btn[data-filter="' + opts.filter + '"]');
        if (clientTab) {
            document.querySelectorAll('#clientProjectFilterTabs .filter-btn').forEach(function (b) {
                b.classList.remove('active');
            });
            clientTab.classList.add('active');
            window._clientProjectFilter = opts.filter;
            if (typeof window.applyClientProjectFilter === 'function') window.applyClientProjectFilter();
        }
        var adminTab = document.querySelector('#adminProjectFilterTabs .filter-btn[data-filter="' + opts.filter + '"]');
        if (adminTab) {
            document.querySelectorAll('#adminProjectFilterTabs .filter-btn').forEach(function (b) {
                b.classList.remove('active');
            });
            adminTab.classList.add('active');
            window._adminProjectFilter = opts.filter;
            if (typeof window.renderAdminProjectsTable === 'function') window.renderAdminProjectsTable();
        }
    }
    if (sectionId === 'admin-analytics' && typeof initAdminCharts === 'function') initAdminCharts();
                if (sectionId === 'admin-content' && typeof renderAdminWebsiteProjects === 'function') renderAdminWebsiteProjects();
}

// ===== HELPER FUNCTIONS =====

function escapeAttr(s) {
    return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function apiFetch(url, options) {
    options = options || {};
    var token = sessionStorage.getItem('authToken');
    var headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch((window.API_BASE || '') + url, Object.assign({}, options, { headers: headers }));
}

function logout() {
    sessionStorage.removeItem('authToken');
    sessionStorage.removeItem('currentUser');
    
    // Determine correct login page based on current path
    var currentPath = window.location.pathname;
    
    if (currentPath.includes('/admin/')) {
        window.location.href = '/admin/login/';
    } else if (currentPath.includes('/client/')) {
        window.location.href = '/client/login/';
    } else if (currentPath.includes('/employee/')) {
        window.location.href = '/employee/login/';
    } else if (currentPath.includes('/foreman/')) {
        window.location.href = '/foreman/login/';
    } else {
        // Fallback to main index
        window.location.href = '/';
    }
}

function displayUserInfo(user) {
    document.querySelectorAll('.user-avatar img').forEach(function (img) {
        img.src = user.avatar || 'https://ui-avatars.com/api/?name=' + encodeURIComponent(user.name) + '&background=20c4b4&color=fff&size=128';
    });
    document.querySelectorAll('.user-name').forEach(function (el) {
        el.textContent = user.name || user.email.split('@')[0];
    });
    document.querySelectorAll('.user-email').forEach(function (el) {
        el.textContent = user.email;
    });
    document.querySelectorAll('.user-role').forEach(function (el) {
        el.textContent = user.role.charAt(0).toUpperCase() + user.role.slice(1);
        el.className = 'user-role role-' + user.role;
    });
}

function getProfileKey(email) {
    return email ? 'portalProfile_' + email.replace(/[^a-z0-9]/gi, '_') : null;
}

function setupPortalProfile(portal, currentUser) {
    if (!currentUser || !currentUser.email) return;
    var key = getProfileKey(currentUser.email);
    var prof = window.__portalUserProfile || {};
    var profile = {
        name: prof.name || currentUser.name,
        email: prof.email || currentUser.email,
        phone: prof.phone || '',
        avatar: prof.avatar || currentUser.avatar,
        password: prof.password || ''
    };
    var prefix = portal === 'client' ? 'client' : portal === 'admin' ? 'admin' : 'employee';
    var nameEl = document.getElementById(prefix + 'ProfileName');
    var emailEl = document.getElementById(prefix + 'ProfileEmail');
    var phoneEl = document.getElementById(prefix + 'ProfilePhone');
    var photoEl = document.getElementById(prefix + 'ProfilePhoto');
    var photoInput = document.getElementById(prefix + 'ProfilePhotoInput');
    var form = document.getElementById(prefix + 'ProfileForm');
    if (nameEl) nameEl.value = profile.name || currentUser.name || '';
    if (emailEl) emailEl.value = profile.email || currentUser.email || '';
    if (phoneEl) phoneEl.value = profile.phone || '';
    if (photoEl) photoEl.src = profile.avatar || currentUser.avatar || 'https://ui-avatars.com/api/?name=' + encodeURIComponent(profile.name || currentUser.email) + '&background=20c4b4&color=fff&size=128';
    if (photoInput && photoEl) {
        photoInput.addEventListener('change', function () {
            var f = this.files[0];
            if (!f) return;
            var reader = new FileReader();
            reader.onload = function () {
                photoEl.src = reader.result;
                currentUser.avatar = reader.result;
                sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
                document.querySelectorAll('.user-avatar img').forEach(function (img) { img.src = reader.result; });
            };
            reader.readAsDataURL(f);
        });
    }
    if (form && key) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var name = document.getElementById(prefix + 'ProfileName').value;
            var email = document.getElementById(prefix + 'ProfileEmail').value;
            var phone = document.getElementById(prefix + 'ProfilePhone').value;
            var newPass = document.getElementById(prefix + 'ProfileNewPassword') ? document.getElementById(prefix + 'ProfileNewPassword').value : '';
            var avatar = photoEl ? photoEl.src : profile.avatar;
            var token = sessionStorage.getItem('authToken');
            fetch((window.API_BASE || '') + '/api/user/profile', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                body: JSON.stringify({ name: name, email: email, phone: phone, avatar: avatar, password: newPass || undefined })
            }).then(function (r) {
                if (!r.ok) throw new Error('save failed');
                window.__portalUserProfile = { name: name, email: email, phone: phone, avatar: avatar };
                currentUser.name = name;
                currentUser.email = email;
                currentUser.avatar = avatar;
                sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
                displayUserInfo(currentUser);
                alert('Profile saved.');
            }).catch(function () {
                alert('Could not save profile. Check your connection.');
            });
        });
    }
}

// ===== DOMContentLoaded =====

document.addEventListener('DOMContentLoaded', async function () {
    // Theme initialization - default to dark
    (function() {
        var saved = localStorage.getItem('theme') || 'dark';
        document.documentElement.setAttribute('data-theme', saved);
    })();

    // Setup notification button event listeners
    setupNotificationButtons();

    // Generic close modal
    document.body.addEventListener('click', function (e) {
        var btn = e.target.closest('.close-modal');
        if (btn && btn.getAttribute('data-close')) {
            var modal = document.getElementById(btn.getAttribute('data-close'));
            if (modal) modal.classList.remove('open');
        }
    });

    // Click-outside to close modals
    ['clientInvoiceViewModal','adminInvoiceViewModal','employeeTimeEditModal','adminInvoiceEditModal',
     'clientProjectViewModal','clientUploadDocModal','clientNotificationsModal','clientAddProjectModal',
     'employeeTaskUpdateModal','employeeNotificationsModal','adminNotificationsModal','adminBroadcastModal',
     'adminWebsiteProjectModal','adminWebsiteServiceModal','adminBlogPostModal'].forEach(function (id) {
        var m = document.getElementById(id);
        if (m) m.addEventListener('click', function (e) { if (e.target === m) m.classList.remove('open'); });
    });

    var path = window.location.pathname;
    var token = sessionStorage.getItem('authToken');
    var currentUser = JSON.parse(sessionStorage.getItem('currentUser') || 'null');

    if (!token || !currentUser) {
        window.location.href = getPortalLoginPath();
        return;
    }

    // Ensure the stored role matches this portal
    var expectedRole = path.includes('/admin/') ? 'admin'
        : path.includes('/employee/') ? 'employee'
        : path.includes('/foreman/') ? 'foreman'
        : path.includes('/client/') ? 'client' : null;
    if (expectedRole && currentUser.role && currentUser.role !== expectedRole) {
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('currentUser');
        window.location.href = getPortalLoginPath();
        return;
    }

    try {
        var r = await fetch((window.API_BASE || '') + '/api/portal/bootstrap', {
            headers: { Authorization: 'Bearer ' + token }
        });
        if (r.status === 401) {
            sessionStorage.removeItem('authToken');
            sessionStorage.removeItem('currentUser');
            window.location.href = getPortalLoginPath();
            return;
        }
        if (r.status === 403) {
            sessionStorage.removeItem('authToken');
            sessionStorage.removeItem('currentUser');
            window.location.href = getPortalLoginPath() + '?pending=1';
            return;
        }
        var data = await r.json();
        Object.keys(data).forEach(function (k) {
            if (k === 'profile') {
                window.__portalUserProfile = data.profile || {};
            } else {
                __portalCache[k] = data[k];
            }
        });
    } catch (e) {
        console.error(e);
    }

    displayUserInfo(currentUser);

    if (path.includes('/client/')) {
        loadClientDashboard();
    } else if (path.includes('/employee/')) {
        loadEmployeeDashboard();
    } else if (path.includes('/admin/')) {
        await loadAdminDashboard();
    }

    refreshNotificationsBadge();

    document.body.addEventListener('click', function (e) {
        var card = e.target.closest('.stat-card-clickable');
        if (!card) return;
        var section = card.getAttribute('data-nav-section');
        if (!section) return;
        var filter = card.getAttribute('data-nav-filter') || '';
        e.preventDefault();
        navigatePortalSection(section, filter ? { filter: filter } : {});
    });

    var logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', function (e) { e.preventDefault(); logout(); });
    }

    function createSidebarOverlay() {
        var overlay = document.createElement('div');
        overlay.className = 'sidebar-overlay';
        overlay.addEventListener('click', function () {
            setMobileSidebarOpen(false);
        });
        document.body.appendChild(overlay);
        return overlay;
    }

    function setMobileSidebarOpen(open) {
        var sidebar = document.querySelector('.sidebar');
        var overlay = document.querySelector('.sidebar-overlay');
        if (sidebar) sidebar.classList.toggle('active', open);
        if (overlay) overlay.classList.toggle('active', open);
        if (window.innerWidth <= 768) {
            document.body.classList.toggle('portal-sidebar-open', open);
        } else {
            document.body.classList.remove('portal-sidebar-open');
        }
    }

    var menuToggle = document.getElementById('menuToggle');
    if (menuToggle) {
        menuToggle.addEventListener('click', function () {
            var sidebar = document.querySelector('.sidebar');
            var isOpen = sidebar && sidebar.classList.contains('active');
            if (!document.querySelector('.sidebar-overlay')) createSidebarOverlay();
            setMobileSidebarOpen(!isOpen);
        });
    }

    document.addEventListener('click', function (e) {
        var sidebar = document.querySelector('.sidebar');
        var overlay = document.querySelector('.sidebar-overlay');
        var toggle = document.getElementById('menuToggle');
        if (window.innerWidth <= 768 && sidebar && sidebar.classList.contains('active') &&
            toggle && !sidebar.contains(e.target) && !toggle.contains(e.target) &&
            overlay && !overlay.contains(e.target)) {
            setMobileSidebarOpen(false);
        }
    });

    window.addEventListener('resize', function () {
        if (window.innerWidth > 768) {
            setMobileSidebarOpen(false);
        }
    });

    if (path.includes('/admin/')) {
        setupAdminInteractions(currentUser);
        setupCommunicationHub();
        setupSiteManagement();
        setupTaskManagement();
        setupFinancialManagement();
        setupMarketingManagement();
        setupApprovalsWorkflow();
        setupFAQManagement();
    }

    if (path.includes('/employee/')) {
        setupEmployeeInteractions(currentUser);
    }

    // Sidebar navigation
    var sidebarLinks = document.querySelectorAll('.sidebar-nav a[data-section]');
    var portalSections = document.querySelectorAll('.portal-section');

    if (sidebarLinks.length && portalSections.length) {
        var firstSectionId = sidebarLinks[0] && sidebarLinks[0].getAttribute('data-section');
        // Check URL hash for current section
        var hashSectionId = window.location.hash ? window.location.hash.substring(1) : null;
        var initialSectionId = hashSectionId || firstSectionId;

        portalSections.forEach(function (sec) {
            sec.style.display = sec.id === initialSectionId ? '' : 'none';
        });

        // Update active state based on initial section
        document.querySelectorAll('.sidebar-nav a').forEach(function (a) { a.classList.remove('active'); });
        var initialLink = document.querySelector('.sidebar-nav a[data-section="' + initialSectionId + '"]');
        if (initialLink) initialLink.classList.add('active');

        // Land at top of dashboard (avoid leftover scroll / hash jump on mobile)
        window.scrollTo(0, 0);

        sidebarLinks.forEach(function (link) {
            link.addEventListener('click', function (e) {
                e.preventDefault();
                var sectionId = this.getAttribute('data-section');
                document.querySelectorAll('.sidebar-nav a').forEach(function (a) { a.classList.remove('active'); });
                this.classList.add('active');
                portalSections.forEach(function (sec) {
                    sec.style.display = sec.id === sectionId ? '' : 'none';
                });
                // Update URL hash without scrolling the page
                if (history.replaceState) {
                    history.replaceState(null, '', window.location.pathname + window.location.search + '#' + sectionId);
                } else {
                    window.location.hash = sectionId;
                }
                window.scrollTo(0, 0);
                if (sectionId === 'admin-analytics' && typeof initAdminCharts === 'function') initAdminCharts();
                if (sectionId === 'admin-team') renderAdminTeamTable();
                if (window.innerWidth <= 768) setMobileSidebarOpen(false);
            });
        });
    }

    // Client portal setup
    if (path.includes('/client/')) {
        var supportForm = document.getElementById('clientSupportForm');
        if (supportForm) {
            supportForm.addEventListener('submit', async function (e) {
                e.preventDefault();
                var name = document.getElementById('supportName').value;
                var email = document.getElementById('supportEmail').value;
                var subject = document.getElementById('supportSubject').value;
                var message = document.getElementById('supportMessage').value;
                
                try {
                    const API_BASE = window.API_BASE || '';
                    const response = await fetch(`${API_BASE}/api/client-support`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name, email, subject, message })
                    });
                    
                    const result = await response.json();
                    
                    if (response.ok) {
                        supportForm.reset();
                        if (currentUser) {
                            var sn = document.getElementById('supportName');
                            var se = document.getElementById('supportEmail');
                            if (sn) sn.value = currentUser.name || '';
                            if (se) se.value = currentUser.email || '';
                        }
                        alert(result.message || 'Thank you. Your support request has been submitted. We will get back to you shortly.');
                    } else {
                        alert(result.error || 'Failed to submit support request. Please try again.');
                    }
                } catch (error) {
                    console.error('Support form error:', error);
                    alert('Failed to submit support request. Please try again.');
                }
            });
        }
        var clientNotificationBtn = document.getElementById('clientNotificationBtn');
        if (clientNotificationBtn) {
            clientNotificationBtn.addEventListener('click', function (e) {
                e.preventDefault();
                openPortalNotificationsModal('clientNotificationsModal');
            });
        }
        setupPortalProfile('client', currentUser);
    }

    if (path.includes('/admin/')) {
        var adminNotificationsBtn = document.getElementById('adminNotificationsBtn');
        if (adminNotificationsBtn) {
            adminNotificationsBtn.addEventListener('click', function (e) {
                e.preventDefault();
                openPortalNotificationsModal('adminNotificationsModal');
            });
        }
        setupPortalProfile('admin', currentUser);
    }

    if (path.includes('/employee/')) {
        var empNotificationsBtn = document.getElementById('employeeNotificationsBtn');
        if (empNotificationsBtn) {
            empNotificationsBtn.addEventListener('click', function (e) {
                e.preventDefault();
                openPortalNotificationsModal('employeeNotificationsModal');
            });
        }
        setupPortalProfile('employee', currentUser);
    }

    // Add Funds modal (client)
    var addFundsBtn = document.getElementById('addFundsBtn');
    var addFundsModal = document.getElementById('clientAddFundsModal');
    var addFundsForm = document.getElementById('clientAddFundsForm');
    if (addFundsBtn && addFundsModal && addFundsForm) {
        addFundsBtn.addEventListener('click', function () { addFundsModal.classList.add('open'); });
        document.querySelectorAll('[data-close="clientAddFundsModal"]').forEach(function (el) {
            el.addEventListener('click', function () { addFundsModal.classList.remove('open'); });
        });
        addFundsModal.addEventListener('click', function (e) {
            if (e.target === addFundsModal) addFundsModal.classList.remove('open');
        });
        addFundsForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var amount = document.getElementById('fundsAmount').value;
            var paymentMethod = document.getElementById('fundsPaymentMethod').value;
            var transactionId = document.getElementById('fundsTransactionId').value;
            var notes = document.getElementById('fundsNotes').value;
            var urlParams = new URLSearchParams(window.location.search);
            var projectId = urlParams.get('projectId') || (window._activeClientProjectId || '');
            if (!projectId && window._clientProjectsList && window._clientProjectsList[0]) {
                projectId = window._clientProjectsList[0].id || window._clientProjectsList[0]._id;
            }
            if (!projectId) {
                alert('Select a project before adding funds.');
                return;
            }
            var token = sessionStorage.getItem('authToken');
            fetch((window.API_BASE || '') + '/api/projects/' + encodeURIComponent(projectId) + '/add-funds', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token
                },
                body: JSON.stringify({
                    amount: amount,
                    paymentMethod: paymentMethod,
                    transactionId: transactionId,
                    notes: notes
                })
            }).then(function (r) {
                if (!r.ok) return r.json().then(function (d) { throw new Error(d.error || 'Failed'); });
                return r.json();
            }).then(function () {
                alert('Funds added successfully! Amount: KES ' + parseFloat(amount).toLocaleString());
                addFundsModal.classList.remove('open');
                addFundsForm.reset();
                loadClientDashboard();
            }).catch(function (err) {
                alert(err.message || 'Failed to add funds');
            });
        });
    }

    // Request Funds modal (admin)
    var requestFundsBtn = document.getElementById('requestFundsBtn');
    var requestFundsModal = document.getElementById('adminRequestFundsModal');
    var requestFundsForm = document.getElementById('adminRequestFundsForm');
    if (requestFundsBtn && requestFundsModal && requestFundsForm) {
        requestFundsBtn.addEventListener('click', function () { requestFundsModal.classList.add('open'); });
        document.querySelectorAll('[data-close="adminRequestFundsModal"]').forEach(function (el) {
            el.addEventListener('click', function () { requestFundsModal.classList.remove('open'); });
        });
        requestFundsModal.addEventListener('click', function (e) {
            if (e.target === requestFundsModal) requestFundsModal.classList.remove('open');
        });
        requestFundsForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var projectSelect = document.getElementById('requestFundsProject');
            var projectId = projectSelect.getAttribute('data-project-id');
            var amount = document.getElementById('requestFundsAmount').value;
            var reason = document.getElementById('requestFundsReason').value;
            var description = document.getElementById('requestFundsDescription').value;
            var dueDate = document.getElementById('requestFundsDueDate').value;
            if (projectId && amount && reason && description) {
                var projects = getStored('portalProjects', []);
                var project = projects.find(function (p) { return String(p.id) === projectId; });
                if (project) {
                    var requests = getStored('adminFundRequests', []);
                    requests.push({
                        id: Date.now(), projectId: projectId, projectName: project.name,
                        clientName: project.client, clientEmail: project.clientEmail || '',
                        amount: 'KSH ' + parseFloat(amount).toLocaleString(),
                        amountValue: parseFloat(amount), reason: reason,
                        description: description, dueDate: dueDate,
                        date: new Date().toISOString(), status: 'pending'
                    });
                    setStored('adminFundRequests', requests);
                    var clientNotifications = getStored('clientNotifications', []);
                    clientNotifications.push({
                        id: Date.now(), type: 'fund_request',
                        title: 'Fund Request - ' + project.name,
                        message: 'A fund request of KSH ' + parseFloat(amount).toLocaleString() + ' has been sent for ' + project.name + '. Reason: ' + reason + '. Due date: ' + dueDate + '.',
                        amount: amount, projectName: project.name, clientName: project.client,
                        date: new Date().toISOString(), read: false
                    });
                    setStored('clientNotifications', clientNotifications);
                    var messages = getStored('portalMessages', []);
                    messages.push({
                        from: 'admin@aisconcepts.com', to: project.clientEmail || 'client',
                        project: project.name,
                        subject: 'Fund Request - KSH ' + parseFloat(amount).toLocaleString(),
                        body: 'Dear ' + project.client + ',\n\nWe are requesting funds of KSH ' + parseFloat(amount).toLocaleString() + ' for the project "' + project.name + '".\n\nReason: ' + reason + '\nDescription: ' + description + '\nDue Date: ' + dueDate + '\n\nPlease process this request at your earliest convenience.\n\nThank you,\nAIS Concepts Team',
                        timestamp: new Date().toISOString(), type: 'fund_request'
                    });
                    setStored('portalMessages', messages);
                    alert('Fund request of KSH ' + parseFloat(amount).toLocaleString() + ' sent to ' + project.client + '! The client will be notified.');
                    requestFundsModal.classList.remove('open');
                    requestFundsForm.reset();
                    if (typeof refreshNotificationsBadge === 'function') refreshNotificationsBadge();
                }
            }
        });
    }
});

// ===== ADMIN INTERACTIONS =====

function setupAdminInteractions(currentUser) {
    var adminAddClientBtn = document.getElementById('adminAddClientBtn');
    var adminAddClientForm = document.getElementById('adminAddClientForm');
    var adminClientsTableBody = document.getElementById('adminClientsTableBody');

    if (adminAddClientBtn) {
        adminAddClientBtn.addEventListener('click', function () {
            var modal = document.getElementById('adminAddClientModal');
            if (modal) modal.classList.add('open');
        });
    }

    if (adminAddClientForm) {
        adminAddClientForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var name = document.getElementById('clientName').value;
            var email = document.getElementById('clientEmail').value;
            var phone = document.getElementById('clientPhone').value;
            var company = document.getElementById('clientCompany').value;
            var address = document.getElementById('clientAddress').value;
            var notes = document.getElementById('clientNotes').value;
            if (!name || !email) { alert('Please fill in at least name and email'); return; }
            var clients = getStored('portalClients', []);
            clients.push({ id: Date.now(), name: name, email: email, phone: phone, company: company, address: address, notes: notes, date: new Date().toISOString(), projects: [] });
            setStored('portalClients', clients);
            renderAdminClientsTable();
            adminAddClientForm.reset();
            document.getElementById('adminAddClientModal').classList.remove('open');
            alert('Client added successfully!');
        });
    }

    var adminAddForemanBtn = document.getElementById('adminAddForemanBtn');
    var adminForemanForm = document.getElementById('adminForemanForm');

    if (adminAddForemanBtn) {
        adminAddForemanBtn.addEventListener('click', function () {
            var modal = document.getElementById('adminForemanModal');
            if (modal) modal.classList.add('open');
        });
    }

    if (adminForemanForm) {
        adminForemanForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var name = document.getElementById('adminForemanName').value;
            var id = document.getElementById('adminForemanId').value;
            var email = document.getElementById('adminForemanEmail').value;
            var phone = document.getElementById('adminForemanPhone').value;
            var password = document.getElementById('adminForemanPassword').value;
            var confirmPassword = document.getElementById('adminForemanConfirmPassword').value;
            if (password !== confirmPassword) { alert('Passwords do not match!'); return; }
            if (!name || !id || !password) { alert('Please fill in all required fields!'); return; }
            var newForeman = {
                name: name, id: id,
                email: email || (id.toLowerCase().replace(/\s/g, '') + '@aisconcepts.com'),
                phone: phone, password: password, role: 'foreman', status: 'active',
                assignedProjects: [], createdAt: new Date().toISOString()
            };
            var authToken = sessionStorage.getItem('authToken');
            fetch(window.API_BASE + '/api/foreman/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
                body: JSON.stringify(newForeman)
            }).then(function (response) {
                if (!response.ok) {
                    return response.text().then(function (text) {
                        var errorData = JSON.parse(text);
                        if (errorData.error && errorData.error.includes('already exists')) {
                            throw new Error('Foreman already exists with this email or phone. Please use different credentials or update the existing foreman.');
                        }
                        throw new Error('Failed to save foreman to database: ' + response.status + ' ' + text);
                    });
                }
                return response.json();
            }).then(function () {
                var modal = document.getElementById('adminForemanModal');
                if (modal) modal.classList.remove('open');
                adminForemanForm.reset();
                renderAdminForemenTable();
                alert('Foreman created successfully!');
            }).catch(function (error) {
                console.error('Error creating foreman account:', error);
                alert('There was an issue creating the foreman account: ' + error.message);
            });
        });
    }

    renderAdminClientsTable();
    renderAdminForemenTable();
    renderAdminTeamTable();

    async function renderAdminClientsTable() {
        var tbody = adminClientsTableBody;
        if (!tbody) return;
        
        // Fetch actual client users from database
        var clients = [];
        try {
            var response = await fetch((window.API_BASE || '') + '/api/admin/users?role=client', {
                headers: { Authorization: 'Bearer ' + sessionStorage.getItem('authToken') }
            });
            if (response.ok) {
                clients = await response.json();
            }
        } catch (e) {
            console.warn('Failed to fetch clients:', e);
        }
        
        // Filter to only show clients
        clients = clients.filter(function(u) {
            return (u.role || '').toLowerCase() === 'client';
        });
        
        if (clients.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;">No clients found. Clients will appear here when they register accounts.</td></tr>';
            return;
        }
        
        tbody.innerHTML = clients.map(function (client) {
            return '<tr>' +
                '<td>' + escapeHtml(client.name || client.email) + '</td>' +
                '<td>' + escapeHtml(client.email) + '</td>' +
                '<td>' + escapeHtml(client.phone || '-') + '</td>' +
                '<td>0</td>' +
                '<td>KES 0</td>' +
                '<td>' + (client.status || 'Active') + '</td>' +
                '<td>' + (client.lastLogin && client.lastLogin !== '-' ? new Date(client.lastLogin).toLocaleDateString() : 'Never') + '</td>' +
                '</tr>';
        }).join('');
        
        // Update stats
        var totalClientsCount = document.getElementById('totalClientsCount');
        if (totalClientsCount) totalClientsCount.textContent = String(clients.length);
    }

    window.editClient = function (clientId) {
        var clients = getStored('portalClients', []);
        var client = clients.find(function (c) { return c.id === clientId; });
        if (!client) return;
        document.getElementById('clientName').value = client.name || '';
        document.getElementById('clientEmail').value = client.email || '';
        document.getElementById('clientPhone').value = client.phone || '';
        document.getElementById('clientCompany').value = client.company || '';
        document.getElementById('clientAddress').value = client.address || '';
        document.getElementById('clientNotes').value = client.notes || '';
        document.getElementById('adminAddClientModal').classList.add('open');
    };

    window.deleteClient = function (clientId) {
        if (!confirm('Are you sure you want to delete this client?')) return;
        var clients = getStored('portalClients', []);
        setStored('portalClients', clients.filter(function (c) { return c.id !== clientId; }));
        renderAdminClientsTable();
        alert('Client deleted successfully!');
    };

    function renderAdminForemenTable() {
        var tbody = document.getElementById('adminForemenTableBody');
        if (!tbody) return;
        var authToken = sessionStorage.getItem('authToken');
        fetch(window.API_BASE + '/api/users?role=foreman', {
            headers: { 'Authorization': 'Bearer ' + authToken }
        }).then(function (response) {
            if (!response.ok) throw new Error('Failed to load foremen: ' + response.status);
            return response.json();
        }).then(function (foremen) {
            if (!foremen.length) {
                tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;">No foremen added yet. Click "Create Foreman Account" to get started.</td></tr>';
                return;
            }
            renderForemenTableData(foremen);
        }).catch(function (error) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;color:#ff6b6b;">Error loading foremen: ' + escapeHtml(error.message) + '</td></tr>';
        });
    }

    function renderForemenTableData(foremen) {
        var tbody = document.getElementById('adminForemenTableBody');
        if (!tbody) return;
        tbody.innerHTML = foremen.map(function (foreman) {
            var fid = escapeAttr(foreman._id || foreman.id || '');
            return '<tr>' +
                '<td>' + escapeHtml(foreman.name) + '</td>' +
                '<td>' + escapeHtml(foreman.email) + '</td>' +
                '<td>' + escapeHtml(foreman.phone) + '</td>' +
                '<td>' + (foreman.assignedProjects ? foreman.assignedProjects.length : 0) + '</td>' +
                '<td><span class="status-badge status-' + escapeHtml(foreman.status || 'active') + '">' + escapeHtml(foreman.status || 'Active') + '</span></td>' +
                '<td>' + new Date(foreman.createdAt).toLocaleDateString() + '</td>' +
                '<td>' +
                '<button class="btn-icon" onclick="editForeman(\'' + fid + '\')" title="Edit foreman"><i class="fas fa-edit"></i></button> ' +
                '<button class="btn-icon" onclick="deleteForeman(\'' + fid + '\')" title="Delete foreman"><i class="fas fa-trash"></i></button>' +
                '</td></tr>';
        }).join('');
    }

    window.editForeman = function (foremanId) {
        var authToken = sessionStorage.getItem('authToken');
        fetch(window.API_BASE + '/api/users/' + foremanId, {
            headers: { 'Authorization': 'Bearer ' + authToken }
        }).then(function (response) {
            if (!response.ok) throw new Error('Failed to load foreman data');
            return response.json();
        }).then(function (foreman) {
            document.getElementById('adminForemanName').value = foreman.name || '';
            document.getElementById('adminForemanId').value = foreman._id || foreman.id || '';
            document.getElementById('adminForemanEmail').value = foreman.email || '';
            document.getElementById('adminForemanPhone').value = foreman.phone || '';
            document.getElementById('adminForemanPassword').value = '';
            document.getElementById('adminForemanConfirmPassword').value = '';
            document.getElementById('adminForemanModal').classList.add('open');
        }).catch(function () {
            alert('Failed to load foreman data. Please try again.');
        });
    };

    window.deleteForeman = function (foremanId) {
        if (!confirm('Are you sure you want to delete this foreman?')) return;
        fetch(window.API_BASE + '/api/foreman/' + foremanId, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') }
        }).then(function (response) {
            if (!response.ok) throw new Error('Failed to delete foreman');
            return response.json();
        }).then(function () {
            renderAdminForemenTable();
            alert('Foreman deleted successfully!');
        }).catch(function () {
            alert('Failed to delete foreman. Please try again.');
        });
    };

    // Team Management Functions
    async function renderAdminTeamTable() {
        var tbody = document.getElementById('adminTeamTableBody');
        if (!tbody) return;
        
        var authToken = sessionStorage.getItem('authToken');
        
        try {
            var response = await fetch(window.API_BASE + '/api/team', {
                headers: { 'Authorization': 'Bearer ' + authToken }
            });
            
            if (!response.ok) throw new Error('Failed to load team members');
            
            var teamMembers = await response.json();
            
            if (teamMembers.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;">No team members found. Add your first team member to get started.</td></tr>';
                return;
            }
            
            tbody.innerHTML = teamMembers.map(function(member) {
                var photoHtml = member.photo
                    ? '<img src="' + member.photo + '" alt="' + member.name + '" style="width:50px;height:50px;border-radius:50%;object-fit:cover;">'
                    : '<div style="width:50px;height:50px;border-radius:50%;background:#e5e7eb;display:flex;align-items:center;justify-content:center;font-size:1.25rem;color:#6b7280;">' + member.name.charAt(0) + '</div>';

                var specialtiesHtml = Array.isArray(member.specialties) && member.specialties.length > 0
                    ? member.specialties.map(function(s) { return '<span style="display:inline-block;padding:2px 8px;margin:2px;background:#e5e7eb;border-radius:12px;font-size:0.75rem;">' + s + '</span>'; }).join('')
                    : '<span style="color:#9ca3af;font-size:0.875rem;">No specialties</span>';

                return '<tr>' +
                    '<td>' + photoHtml + '</td>' +
                    '<td>' + member.name + '</td>' +
                    '<td>' + member.role + '</td>' +
                    '<td>' + specialtiesHtml + '</td>' +
                    '<td>' + member.order + '</td>' +
                    '<td><span style="padding:4px 12px;border-radius:12px;font-size:0.75rem;background:' + (member.isActive ? '#dcfce7;color:#166534' : '#fee2e2;color:#991b1b') + ';">' + (member.isActive ? 'Active' : 'Inactive') + '</span></td>' +
                    '<td>' +
                        '<button class="btn btn-sm" onclick="editTeamMember(\'' + member._id + '\')" style="margin-right:4px;" title="Edit"><i class="fas fa-edit"></i></button>' +
                        '<button class="btn btn-sm btn-danger" onclick="deleteTeamMember(\'' + member._id + '\')" title="Delete"><i class="fas fa-trash"></i></button>' +
                    '</td>' +
                    '</tr>';
            }).join('');
            
        } catch (error) {
            console.error('Error loading team members:', error);
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;">Failed to load team members. Please try again.</td></tr>';
        }
    }

    window.editTeamMember = function(teamMemberId) {
        var authToken = sessionStorage.getItem('authToken');
        
        fetch(window.API_BASE + '/api/team/' + teamMemberId, {
            headers: { 'Authorization': 'Bearer ' + authToken }
        }).then(function(response) {
            if (!response.ok) throw new Error('Failed to load team member');
            return response.json();
        }).then(function(member) {
            // Populate modal for editing
            document.getElementById('teamMemberModalTitle').textContent = 'Edit Team Member';
            document.getElementById('teamMemberEditId').value = member._id;
            document.getElementById('teamMemberName').value = member.name || '';
            document.getElementById('teamMemberRole').value = member.role || '';
            document.getElementById('teamMemberBio').value = member.bio || '';
            document.getElementById('teamMemberPhotoUrl').value = member.photo || '';
            document.getElementById('teamMemberPhotoUrlInput').value = member.photo || '';
            document.getElementById('teamMemberSpecialties').value = Array.isArray(member.specialties) ? member.specialties.join(', ') : '';
            document.getElementById('teamMemberOrder').value = member.order || 0;
            document.getElementById('teamMemberIsActive').checked = member.isActive !== false;

            // Show photo preview if exists
            var photoPreview = document.getElementById('teamMemberPhotoPreview');
            var photoPreviewImg = document.getElementById('teamMemberPhotoPreviewImg');
            if (member.photo) {
                photoPreviewImg.src = member.photo;
                photoPreview.style.display = 'block';
            } else {
                photoPreview.style.display = 'none';
            }

            // Open modal
            document.getElementById('adminTeamMemberModal').classList.add('open');
        }).catch(function(error) {
            console.error('Error loading team member:', error);
            alert('Failed to load team member: ' + error.message);
        });
    };

    window.deleteTeamMember = function(teamMemberId) {
        if (!confirm('Are you sure you want to delete this team member?')) return;
        
        var authToken = sessionStorage.getItem('authToken');
        
        fetch(window.API_BASE + '/api/team/' + teamMemberId, {
            method: 'DELETE',
            headers: { 'Authorization': 'Bearer ' + authToken }
        }).then(function(response) {
            if (!response.ok) throw new Error('Failed to delete team member');
            return response.json();
        }).then(function() {
            renderAdminTeamTable();
            alert('Team member deleted successfully!');
        }).catch(function(error) {
            console.error('Error deleting team member:', error);
            alert('Failed to delete team member: ' + error.message);
        });
    };

    // Add Team Member button handler
    var adminAddTeamMemberBtn = document.getElementById('adminAddTeamMemberBtn');
    if (adminAddTeamMemberBtn) {
        adminAddTeamMemberBtn.addEventListener('click', function() {
            // Reset form for adding new team member
            document.getElementById('teamMemberModalTitle').textContent = 'Add Team Member';
            document.getElementById('teamMemberEditId').value = '';
            document.getElementById('teamMemberName').value = '';
            document.getElementById('teamMemberRole').value = '';
            document.getElementById('teamMemberBio').value = '';
            document.getElementById('teamMemberPhoto').value = '';
            document.getElementById('teamMemberPhotoUrl').value = '';
            document.getElementById('teamMemberPhotoUrlInput').value = '';
            document.getElementById('teamMemberSpecialties').value = '';
            document.getElementById('teamMemberOrder').value = '0';
            document.getElementById('teamMemberIsActive').checked = true;
            document.getElementById('teamMemberPhotoPreview').style.display = 'none';

            // Open modal
            document.getElementById('adminTeamMemberModal').classList.add('open');
        });
    }

    // Team Member Modal close handlers
    document.querySelectorAll('[data-close="adminTeamMemberModal"]').forEach(function(el) {
        el.addEventListener('click', function() {
            document.getElementById('adminTeamMemberModal').classList.remove('open');
        });
    });

    var teamMemberModal = document.getElementById('adminTeamMemberModal');
    if (teamMemberModal) {
        teamMemberModal.addEventListener('click', function(e) {
            if (e.target === teamMemberModal) {
                teamMemberModal.classList.remove('open');
            }
        });
    }

    // Team Member photo preview
    var teamMemberPhotoInput = document.getElementById('teamMemberPhoto');
    var teamMemberPhotoUrlInput = document.getElementById('teamMemberPhotoUrlInput');
    if (teamMemberPhotoInput) {
        teamMemberPhotoInput.addEventListener('change', function(e) {
            var file = e.target.files[0];
            if (file) {
                var reader = new FileReader();
                reader.onload = function(e) {
                    document.getElementById('teamMemberPhotoPreviewImg').src = e.target.result;
                    document.getElementById('teamMemberPhotoPreview').style.display = 'block';
                };
                reader.readAsDataURL(file);
            }
        });
    }

    // Team Member photo URL preview
    if (teamMemberPhotoUrlInput) {
        teamMemberPhotoUrlInput.addEventListener('input', function(e) {
            var url = e.target.value.trim();
            if (url) {
                document.getElementById('teamMemberPhotoPreviewImg').src = url;
                document.getElementById('teamMemberPhotoPreview').style.display = 'block';
            } else {
                document.getElementById('teamMemberPhotoPreview').style.display = 'none';
            }
        });
    }

    // Team Member form submission
    var teamMemberForm = document.getElementById('adminTeamMemberForm');
    if (teamMemberForm) {
        teamMemberForm.addEventListener('submit', async function(e) {
            e.preventDefault();

            var authToken = sessionStorage.getItem('authToken');
            var editId = document.getElementById('teamMemberEditId').value;
            var name = document.getElementById('teamMemberName').value;
            var role = document.getElementById('teamMemberRole').value;
            var bio = document.getElementById('teamMemberBio').value;
            var specialties = document.getElementById('teamMemberSpecialties').value;
            var order = parseInt(document.getElementById('teamMemberOrder').value) || 0;
            var isActive = document.getElementById('teamMemberIsActive').checked;
            var photoFile = document.getElementById('teamMemberPhoto').files[0];
            var photoUrlInput = document.getElementById('teamMemberPhotoUrlInput').value.trim();
            var existingPhotoUrl = document.getElementById('teamMemberPhotoUrl').value;

            if (!name || !role || !bio) {
                alert('Name, role, and bio are required.');
                return;
            }

            var teamMemberData = {
                name: name,
                role: role,
                bio: bio,
                specialties: specialties ? specialties.split(',').map(function(s) { return s.trim(); }) : [],
                order: order,
                isActive: isActive
            };

            try {
                // Priority: URL input > file upload > existing photo
                if (photoUrlInput) {
                    // Use URL input directly
                    teamMemberData.photo = photoUrlInput;
                } else if (photoFile) {
                    // Upload photo if a new file is selected
                    var formData = new FormData();
                    formData.append('image', photoFile);

                    var uploadResponse = await fetch(window.API_BASE + '/api/upload-image', {
                        method: 'POST',
                        headers: {
                            'Authorization': 'Bearer ' + authToken
                        },
                        body: formData
                    });

                    if (!uploadResponse.ok) {
                        var uploadError = await uploadResponse.json();
                        var errorMsg = uploadError.error || 'Failed to upload image';
                        var errorDetails = uploadError.details ? '\n\nDetails: ' + uploadError.details : '';
                        var suggestion = '\n\nTip: You can paste an image URL directly in the "Photo URL" field below the file upload instead.';
                        throw new Error(errorMsg + errorDetails + suggestion);
                    }

                    var uploadResult = await uploadResponse.json();
                    teamMemberData.photo = uploadResult.url;
                } else if (existingPhotoUrl) {
                    // Keep existing photo if no new file uploaded
                    teamMemberData.photo = existingPhotoUrl;
                }

                var url, method;
                if (editId) {
                    url = window.API_BASE + '/api/team/' + editId;
                    method = 'PUT';
                } else {
                    url = window.API_BASE + '/api/team';
                    method = 'POST';
                }

                var response = await fetch(url, {
                    method: method,
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + authToken
                    },
                    body: JSON.stringify(teamMemberData)
                });

                if (!response.ok) {
                    var error = await response.json();
                    throw new Error(error.error || 'Failed to save team member');
                }

                renderAdminTeamTable();
                document.getElementById('adminTeamMemberModal').classList.remove('open');
                teamMemberForm.reset();
                document.getElementById('teamMemberPhotoPreview').style.display = 'none';
                alert(editId ? 'Team member updated successfully!' : 'Team member added successfully!');
            } catch (error) {
                console.error('Error saving team member:', error);
                alert('Failed to save team member: ' + error.message);
            }
        });
    }

    // Invoices
    var newInvoiceBtn = document.getElementById('adminNewInvoiceBtn');
    var invoiceModal = document.getElementById('adminInvoiceModal');
    var invoiceForm = document.getElementById('adminInvoiceForm');
    if (newInvoiceBtn && invoiceModal) {
        newInvoiceBtn.addEventListener('click', function () { invoiceModal.classList.add('open'); });
    }
    document.querySelectorAll('[data-close="adminInvoiceModal"]').forEach(function (el) {
        el.addEventListener('click', function () { document.getElementById('adminInvoiceModal').classList.remove('open'); });
    });
    if (invoiceModal) invoiceModal.addEventListener('click', function (e) { if (e.target === invoiceModal) invoiceModal.classList.remove('open'); });
    if (invoiceForm) {
        invoiceForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var payload = {
                number: document.getElementById('invNumber').value,
                clientEmail: document.getElementById('invClient').value,
                project: document.getElementById('invProject').value || '',
                amount: document.getElementById('invAmount').value,
                dueDate: document.getElementById('invDueDate').value,
                status: document.getElementById('invStatus').value
            };
            var token = sessionStorage.getItem('authToken');
            fetch((window.API_BASE || '') + '/api/invoices', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token
                },
                body: JSON.stringify(payload)
            }).then(function (r) {
                if (!r.ok) return r.json().then(function (d) { throw new Error(d.error || 'Failed'); });
                return r.json();
            }).then(function (inv) {
                var invoices = getStored('portalInvoices', []);
                invoices.push({
                    id: inv.id || inv._id || Date.now(),
                    number: inv.number || inv.invoiceNumber || payload.number,
                    client: payload.clientEmail,
                    project: payload.project,
                    amount: payload.amount,
                    dueDate: payload.dueDate,
                    status: payload.status
                });
                setStored('portalInvoices', invoices);
                renderAdminInvoices(document.getElementById('adminInvoicesBody'));
                invoiceForm.reset();
                invoiceModal.classList.remove('open');
            }).catch(function (err) {
                alert(err.message || 'Failed to create invoice');
            });
        });
    }

    var invoiceEditModal = document.getElementById('adminInvoiceEditModal');
    var invoiceEditForm = document.getElementById('adminInvoiceEditForm');
    if (invoiceEditModal) {
        document.querySelectorAll('[data-close="adminInvoiceEditModal"]').forEach(function (el) {
            el.addEventListener('click', function () { invoiceEditModal.classList.remove('open'); });
        });
        invoiceEditModal.addEventListener('click', function (e) { if (e.target === invoiceEditModal) invoiceEditModal.classList.remove('open'); });
    }
    if (invoiceEditForm) {
        invoiceEditForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var num = document.getElementById('invEditNumber').value;
            var invoices = getStored('portalInvoices', []);
            var idx = invoices.findIndex(function (i) { return i.number === num; });
            if (idx >= 0) {
                invoices[idx] = Object.assign({}, invoices[idx], {
                    client: document.getElementById('invEditClient').value,
                    project: document.getElementById('invEditProject').value || '',
                    amount: document.getElementById('invEditAmount').value,
                    dueDate: document.getElementById('invEditDueDate').value,
                    status: document.getElementById('invEditStatus').value
                });
                setStored('portalInvoices', invoices);
                renderAdminInvoices(document.getElementById('adminInvoicesBody'));
                invoiceEditModal.classList.remove('open');
            }
        });
    }

    // Assignments — write through to EnhancedProject so employees see them
    var assignForm = document.getElementById('assignProjectForm');
    var assignmentsBody = document.getElementById('assignmentsTableBody');
    var assignments = getStored('assignments', []);
    renderAssignments(assignmentsBody, assignments);

    if (assignForm && assignmentsBody) {
        window.populateProjectDropdown('assignProjectName');
        assignForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var projectSelect = document.getElementById('assignProjectName');
            var projectId = projectSelect ? projectSelect.value : '';
            var projectOpt = projectSelect && projectSelect.options[projectSelect.selectedIndex];
            var projectName = projectOpt ? (projectOpt.getAttribute('data-name') || projectOpt.textContent) : '';
            var employeeEmail = (document.getElementById('assignEmployeeEmail').value || '').trim();
            var due = document.getElementById('assignDueDate').value;
            var notes = document.getElementById('assignNotes').value;
            var deadline = document.getElementById('assignDeadline') ? document.getElementById('assignDeadline').value : '';
            var clientEmailEl = document.getElementById('assignClientEmail');
            var clientEmail = clientEmailEl ? clientEmailEl.value.trim() : '';
            if (!projectId) {
                alert('Please select a project.');
                return;
            }
            if (!employeeEmail) {
                alert('Please enter the employee email.');
                return;
            }
            window.assignEmployeeToProjectApi(projectId, {
                employeeEmail: employeeEmail,
                duties: notes || ''
            }).then(function (data) {
                var row = data.assignment || {
                    project: projectName,
                    employeeEmail: employeeEmail,
                    due: due,
                    deadline: deadline || due,
                    notes: notes,
                    clientEmail: clientEmail || undefined,
                    projectId: projectId
                };
                if (due) row.due = due;
                if (deadline) row.deadline = deadline;
                if (clientEmail) row.clientEmail = clientEmail;
                var updated = getStored('assignments', []);
                var idx = updated.findIndex(function (a) {
                    return String(a.project) === String(row.project) &&
                        String(a.employeeEmail || '').toLowerCase() === String(employeeEmail).toLowerCase();
                });
                if (idx >= 0) updated[idx] = Object.assign({}, updated[idx], row);
                else updated.push(row);
                setStored('assignments', updated);
                renderAssignments(assignmentsBody, updated);
                assignForm.reset();
                if (typeof renderAdminProjectsTable === 'function') renderAdminProjectsTable();
                alert('Project assigned. The employee will see it on their portal.');
            }).catch(function (err) {
                alert('Failed to assign: ' + (err.message || 'Please try again.'));
            });
        });
    }

    // Messages
    var messages = getStored('portalMessages', []);
    var adminNotifInner = document.getElementById('adminMessagesListInner');
    if (adminNotifInner) renderMessagesAsCards(adminNotifInner, messages);

    var adminMessageForm = document.getElementById('adminMessageForm');
    if (adminMessageForm) {
        adminMessageForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var to = document.getElementById('messageTo').value;
            var project = document.getElementById('messageProject').value;
            var bodyEl = document.getElementById('messageBody');
            var body = bodyEl ? bodyEl.value : '';
            var token = sessionStorage.getItem('authToken');
            fetch((window.API_BASE || '') + '/api/admin/send-message', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                body: JSON.stringify({ to: to, project: project, body: body })
            }).then(function (r) {
                if (!r.ok) throw new Error('fail');
                return r.json();
            }).then(function () {
                var updated = getStored('portalMessages', []);
                updated.push({ from: currentUser ? currentUser.email : 'admin', to: to, project: project, body: body, timestamp: new Date().toISOString() });
                setStored('portalMessages', updated);
                if (adminNotifInner) renderMessagesAsCards(adminNotifInner, updated);
                adminMessageForm.reset();
                refreshNotificationsBadge();
            }).catch(function () {
                alert('Could not send message.');
            });
        });
    }

    // Users
    var addUserBtn = document.getElementById('adminAddUserBtn');
    var userModal = document.getElementById('adminUserModal');
    var userForm = document.getElementById('adminUserForm');
    if (addUserBtn && userModal) {
        addUserBtn.addEventListener('click', function () {
            document.getElementById('adminUserModalTitle').textContent = 'Add User';
            document.getElementById('adminUserId').value = '';
            if (userForm) userForm.reset();
            userModal.classList.add('open');
        });
    }
    document.querySelectorAll('[data-close="adminUserModal"]').forEach(function (el) {
        el.addEventListener('click', function () { document.getElementById('adminUserModal').classList.remove('open'); });
    });
    if (userModal) userModal.addEventListener('click', function (e) { if (e.target === userModal) userModal.classList.remove('open'); });
    if (userForm && userModal) {
        userForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var userId = document.getElementById('adminUserId').value;
            if (!userId) {
                alert('Users are created when they register on the Client login or Staff (employee) pages. Approve them under Pending approvals.');
                userModal.classList.remove('open');
                return;
            }
            var token = sessionStorage.getItem('authToken');
            var payload = {
                name: document.getElementById('adminUserName').value,
                email: document.getElementById('adminUserEmail').value,
                role: document.getElementById('adminUserRole').value,
                status: document.getElementById('adminUserStatus').value
            };
            fetch((window.API_BASE || '') + '/api/admin/users/' + encodeURIComponent(userId), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                body: JSON.stringify(payload)
            }).then(function (r) {
                if (!r.ok) {
                    return r.json().then(function (err) { throw new Error(err.error || 'Failed to update user'); });
                }
                return r.json();
            }).then(function (data) {
                var updated = data.user;
                __portalCache.portalUsers = (__portalCache.portalUsers || []).map(function (u) {
                    return String(u.id) === String(userId) ? updated : u;
                });
                renderAdminUsers(document.querySelector('.users-list tbody'), __portalCache.portalUsers);
                userModal.classList.remove('open');
                alert('User updated successfully.');
            }).catch(function (err) {
                alert(err.message || 'Could not update user.');
            });
        });
    }

    // Projects
    var newProjectBtn = document.getElementById('adminNewProjectBtn');
    var projectModal = document.getElementById('adminProjectModal');
    var projectForm = document.getElementById('adminProjectForm');
    var selectedForemanDisplay = document.getElementById('selectedForemanDisplay');
    var selectedForemanNameEl = document.querySelector('.selected-foreman-name');
    var selectedForeman = null;

    // Load clients for project creation dropdown (exposed for editProject)
    window.loadClientsForProject = function loadClientsForProject(done) {
        var clientSelect = document.getElementById('adminProjectClient');
        if (!clientSelect) {
            if (typeof done === 'function') done();
            return Promise.resolve();
        }

        return fetch((window.API_BASE || '') + '/api/users?role=client&status=approved', {
            headers: { 'Authorization': 'Bearer ' + (sessionStorage.getItem('authToken') || '') }
        }).then(function(r) {
            if (!r.ok) throw new Error('Failed to load clients');
            return r.json();
        }).then(function(clients) {
            var selected = clientSelect.value;
            clientSelect.innerHTML = '<option value="">Select a client</option>';
            (clients || []).forEach(function(client) {
                var option = document.createElement('option');
                option.value = client._id || client.id;
                option.textContent = (client.name || 'Client') + ' (' + (client.email || '') + ')';
                clientSelect.appendChild(option);
            });
            if (selected) clientSelect.value = selected;
            if (typeof done === 'function') done();
        }).catch(function(err) {
            console.error('Error loading clients:', err);
            if (typeof done === 'function') done();
        });
    };

    function formatProjectDeadlineValue(project) {
        var raw = project.deadline || project.endDate || project.completionDate || '';
        if (!raw) return '';
        try {
            return new Date(raw).toISOString().slice(0, 10);
        } catch (e) {
            return String(raw).slice(0, 10);
        }
    }

    function snapshotProjectForEdit(project) {
        return {
            _id: project._id || project.id,
            name: project.name || '',
            client: getProjectClientId(project.client),
            locationName: formatProjectLocation(project.location),
            latitude: project.location && typeof project.location === 'object' ? project.location.latitude : '',
            longitude: project.location && typeof project.location === 'object' ? project.location.longitude : '',
            budget: project.budget != null ? project.budget : '',
            progress: project.progress != null ? project.progress : 0,
            category: project.category || 'Commercial',
            status: project.status || 'planning',
            deadline: formatProjectDeadlineValue(project),
            moneyPaid: project.moneyPaid != null ? project.moneyPaid : '',
            moneyUsed: project.moneyUsed != null ? project.moneyUsed : '',
            moneyRemaining: project.moneyRemaining != null ? project.moneyRemaining : '',
            moneyOwed: project.moneyOwed != null ? project.moneyOwed : '',
            foremanId: project.foremanId,
            foremanName: project.foremanName || (project.assignedForeman && project.assignedForeman.name) || '',
            assignedForeman: project.assignedForeman || null
        };
    }

    window.populateAdminProjectForm = function populateAdminProjectForm(project) {
        var snap = snapshotProjectForEdit(project);
        window._editingProjectSnapshot = snap;
        document.getElementById('adminProjectModalTitle').textContent = 'Edit Project';
        document.getElementById('adminProjectId').value = snap._id || '';
        document.getElementById('adminProjectName').value = snap.name;
        document.getElementById('adminProjectClient').value = snap.client;
        document.getElementById('adminProjectBudget').value = snap.budget;
        document.getElementById('adminProjectProgress').value = snap.progress;
        if (document.getElementById('adminProjectCategory')) {
            document.getElementById('adminProjectCategory').value = snap.category;
        }
        document.getElementById('adminProjectStatus').value = snap.status;
        if (document.getElementById('adminProjectDeadline')) {
            document.getElementById('adminProjectDeadline').value = snap.deadline;
        }
        document.getElementById('projectLocationName').value = snap.locationName;
        document.getElementById('projectLatitude').value = snap.latitude || '';
        document.getElementById('projectLongitude').value = snap.longitude || '';
        if (document.getElementById('adminProjectMoneyPaid')) {
            document.getElementById('adminProjectMoneyPaid').value = snap.moneyPaid;
        }
        if (document.getElementById('adminProjectMoneyUsed')) {
            document.getElementById('adminProjectMoneyUsed').value = snap.moneyUsed;
        }
        if (document.getElementById('adminProjectMoneyRemaining')) {
            document.getElementById('adminProjectMoneyRemaining').value = snap.moneyRemaining;
        }
        if (document.getElementById('adminProjectMoneyOwed')) {
            document.getElementById('adminProjectMoneyOwed').value = snap.moneyOwed;
        }
        var sfd = document.getElementById('selectedForemanDisplay');
        var sfn = document.querySelector('.selected-foreman-name');
        var foremanLabel = snap.foremanName;
        if (snap.assignedForeman && typeof snap.assignedForeman === 'object') {
            selectedForeman = snap.assignedForeman;
            if (!selectedForeman.id && !selectedForeman._id && snap.foremanId) {
                selectedForeman.id = snap.foremanId;
            }
            foremanLabel = snap.assignedForeman.name || foremanLabel;
        } else if (snap.foremanName || snap.foremanId) {
            selectedForeman = {
                name: snap.foremanName,
                id: snap.foremanId,
                _id: snap.foremanId
            };
            foremanLabel = snap.foremanName;
        } else {
            selectedForeman = null;
        }
        if (foremanLabel && sfd && sfn) {
            sfn.textContent = foremanLabel;
            sfd.style.display = 'block';
        } else if (sfd) {
            sfd.style.display = 'none';
            if (sfn) sfn.textContent = '';
        }
        var createForemanCb = document.getElementById('createForemanAccount');
        if (createForemanCb) createForemanCb.checked = false;
    };

    if (newProjectBtn && projectModal) {
        newProjectBtn.addEventListener('click', function () {
            document.getElementById('adminProjectModalTitle').textContent = 'New Project';
            document.getElementById('adminProjectId').value = '';
            window._editingProjectSnapshot = null;
            if (projectForm) projectForm.reset();
            selectedForeman = null;
            if (selectedForemanDisplay) selectedForemanDisplay.style.display = 'none';
            if (selectedForemanNameEl) selectedForemanNameEl.textContent = '';
            document.getElementById('projectLocationName').value = '';
            document.getElementById('projectLatitude').value = '';
            document.getElementById('projectLongitude').value = '';
            loadClientsForProject();
            projectModal.classList.add('open');
        });
    }
    var projectExitBtn = document.getElementById('adminProjectExitBtn');
    if (projectExitBtn && projectModal) {
        projectExitBtn.addEventListener('click', function () { projectModal.classList.remove('open'); });
    }
    document.querySelectorAll('[data-close="adminProjectModal"]').forEach(function (el) {
        el.addEventListener('click', function () { document.getElementById('adminProjectModal').classList.remove('open'); });
    });
    if (projectModal) projectModal.addEventListener('click', function (e) { if (e.target === projectModal) projectModal.classList.remove('open'); });

    // Broadcast modal
    var broadcastModal = document.getElementById('adminBroadcastModal');
    var broadcastForm = document.getElementById('adminBroadcastForm');
    document.querySelectorAll('[data-close="adminBroadcastModal"]').forEach(function (el) {
        el.addEventListener('click', function () { if (broadcastModal) broadcastModal.classList.remove('open'); });
    });
    if (broadcastModal) {
        broadcastModal.addEventListener('click', function (e) { if (e.target === broadcastModal) broadcastModal.classList.remove('open'); });
    }
    if (broadcastForm && broadcastModal) {
        broadcastForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var pid = document.getElementById('broadcastProjectId').value;
            var pname = document.getElementById('broadcastProjectName').value;
            var cemail = document.getElementById('broadcastClientEmail').value;
            var msg = document.getElementById('broadcastMessage').value;
            var fileInput = document.getElementById('broadcastImages');
            var files = fileInput && fileInput.files ? Array.prototype.slice.call(fileInput.files) : [];
            
            // Validate image sizes before processing
            if (files.length > 0) {
                var totalSize = 0;
                var maxSize = 5 * 1024 * 1024; // 5MB per file
                var maxTotalSize = 15 * 1024 * 1024; // 15MB total
                
                for (var i = 0; i < files.length; i++) {
                    if (files[i].size > maxSize) {
                        alert('Image "' + files[i].name + '" is too large (max 5MB per image). Please compress the image and try again.');
                        return;
                    }
                    totalSize += files[i].size;
                }
                
                if (totalSize > maxTotalSize) {
                    alert('Total size of all images (' + (totalSize / 1024 / 1024).toFixed(2) + 'MB) exceeds the maximum allowed (15MB). Please use fewer or smaller images.');
                    return;
                }
                
                console.log('Image validation passed. Total size:', (totalSize / 1024 / 1024).toFixed(2), 'MB for', files.length, 'images');
            }
            var token = sessionStorage.getItem('authToken');
            function send(imgs) {
                fetch((window.API_BASE || '') + '/api/admin/client-progress-broadcast', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                    body: JSON.stringify({ projectId: pid, projectName: pname, clientEmail: cemail, message: msg, images: imgs || [] })
                }).then(function (r) {
                    if (!r.ok) throw new Error('fail');
                    return r.json();
                }).then(function () {
                    broadcastModal.classList.remove('open');
                    broadcastForm.reset();
                    refreshNotificationsBadge();
                    alert('Update sent to client.');
                }).catch(function () {
                    alert('Could not send. Ensure client email is set.');
                });
            }
            if (files.length) {
                Promise.all(files.map(function (file) {
                    return new Promise(function (resolve) {
                        var reader = new FileReader();
                        reader.onload = function () { resolve(reader.result); };
                        reader.readAsDataURL(file);
                    });
                })).then(send);
            } else {
                send([]);
            }
        });
    }

    // Foreman selection in project form
    if (projectForm) {
        var selectForemanBtn = document.getElementById('selectForemanBtn');
        var foremanSelectionModal = document.getElementById('foremanSelectionModal');
        var pickExistingForeman = document.getElementById('pickExistingForeman');
        var createNewForeman = document.getElementById('createNewForeman');
        var pickExistingForemanModal = document.getElementById('pickExistingForemanModal');
        var createNewForemanModal = document.getElementById('createNewForemanModal');
        var removeForemanBtn = document.getElementById('removeForemanBtn');

        function updateSelectedForemanDisplay(foreman) {
            if (selectedForemanDisplay && selectedForemanNameEl) {
                selectedForemanNameEl.textContent = foreman.name;
                selectedForemanDisplay.style.display = 'block';
            }
        }

        if (selectForemanBtn) {
            selectForemanBtn.addEventListener('click', function () {
                if (foremanSelectionModal) foremanSelectionModal.classList.add('open');
            });
        }
        if (pickExistingForeman) {
            pickExistingForeman.addEventListener('click', function () {
                if (foremanSelectionModal) foremanSelectionModal.classList.remove('open');
                if (pickExistingForemanModal) {
                    loadExistingForemen();
                    pickExistingForemanModal.classList.add('open');
                }
            });
        }
        if (createNewForeman) {
            createNewForeman.addEventListener('click', function () {
                if (foremanSelectionModal) foremanSelectionModal.classList.remove('open');
                if (createNewForemanModal) createNewForemanModal.classList.add('open');
            });
        }
        if (removeForemanBtn) {
            removeForemanBtn.addEventListener('click', function () {
                selectedForeman = null;
                if (selectedForemanDisplay) selectedForemanDisplay.style.display = 'none';
                if (selectedForemanNameEl) selectedForemanNameEl.textContent = '';
            });
        }

        async function loadExistingForemen() {
            var foremenList = document.getElementById('existingForemenList');
            if (!foremenList) return;
            foremenList.innerHTML = '<p style="text-align:center;color:#64748b;padding:20px;">Loading foremen...</p>';
            try {
                var authToken = sessionStorage.getItem('authToken');
                var response = await fetch(window.API_BASE + '/api/users?role=foreman', {
                    headers: { 'Authorization': 'Bearer ' + authToken }
                });
                var foremen = response.ok ? (await response.json()) : getStored('portalUsers', []).filter(function (u) { return u.role === 'foreman'; });
                displayForemen(foremen);
            } catch (error) {
                var foremen = getStored('portalUsers', []).filter(function (u) { return u.role === 'foreman'; });
                displayForemen(foremen);
            }
        }

        function displayForemen(foremen) {
            var foremenList = document.getElementById('existingForemenList');
            if (!foremenList) return;
            if (!foremen.length) {
                foremenList.innerHTML = '<p style="text-align:center;color:#64748b;padding:20px;">No foremen found in the system</p>';
                return;
            }
            foremenList.innerHTML = '';
            foremen.forEach(function (foreman) {
                var item = document.createElement('div');
                item.className = 'foreman-item';
                item.innerHTML =
                    '<div class="foreman-avatar">' + foreman.name.charAt(0).toUpperCase() + '</div>' +
                    '<div class="foreman-info"><div class="foreman-name">' + escapeHtml(foreman.name) + '</div>' +
                    '<div class="foreman-details">' + escapeHtml(foreman.email || 'No email') + '</div></div>' +
                    '<div class="foreman-status">' + escapeHtml(foreman.status || foreman.approvalStatus || 'Active') + '</div>';
                item.addEventListener('click', function () {
                    document.querySelectorAll('.foreman-item').forEach(function (i) { i.classList.remove('selected'); });
                    item.classList.add('selected');
                    var mongoId = foreman._id || foreman.id;
                    selectedForeman = {
                        _id: mongoId,
                        id: mongoId,
                        name: foreman.name,
                        email: foreman.email || '',
                        phone: foreman.phone || ''
                    };
                    updateSelectedForemanDisplay(selectedForeman);
                    if (pickExistingForemanModal) pickExistingForemanModal.classList.remove('open');
                });
                foremenList.appendChild(item);
            });
        }

        var createNewForemanForm = document.getElementById('createNewForemanForm');
        if (createNewForemanForm) {
            createNewForemanForm.addEventListener('submit', function (e) {
                e.preventDefault();
                var name = document.getElementById('newForemanName').value;
                var id = document.getElementById('newForemanId').value;
                var email = document.getElementById('newForemanEmail').value;
                var phone = document.getElementById('newForemanPhone').value;
                var password = document.getElementById('newForemanPassword').value;
                var confirmPassword = document.getElementById('newForemanConfirmPassword').value;
                if (password !== confirmPassword) { alert('Passwords do not match!'); return; }
                var newForemanObj = {
                    name: name, id: id,
                    email: email || (id.toLowerCase().replace(/\s/g, '') + '@aisconcepts.com'),
                    phone: phone, password: password, role: 'foreman', status: 'active',
                    assignedProjects: [], createdAt: new Date().toISOString()
                };
                var users = getStored('portalUsers', []);
                users.push(newForemanObj);
                setStored('portalUsers', users);
                selectedForeman = newForemanObj;
                updateSelectedForemanDisplay(newForemanObj);
                if (createNewForemanModal) createNewForemanModal.classList.remove('open');
                createNewForemanForm.reset();
                alert('Foreman created successfully!');
            });
        }

        projectForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var id = document.getElementById('adminProjectId').value;
            var isEdit = !!id;
            var snap = isEdit ? window._editingProjectSnapshot : null;

            var projectName = document.getElementById('adminProjectName').value.trim();
            var projectClient = document.getElementById('adminProjectClient').value;
            var projectLocationName = document.getElementById('projectLocationName').value.trim();

            if (isEdit && snap) {
                if (!projectName) projectName = snap.name;
                if (!projectClient) projectClient = snap.client;
                if (!projectLocationName) projectLocationName = snap.locationName;
            }

            if (!isEdit && (!projectName || !projectClient || !projectLocationName)) {
                alert('Please fill in all required fields: Project Name, Client, and Location Name.');
                return;
            }
            if (isEdit && !projectName) {
                alert('Project name is required.');
                return;
            }
            var shouldCreateForemanAccount = document.getElementById('createForemanAccount') && document.getElementById('createForemanAccount').checked;
            if (shouldCreateForemanAccount && !selectedForeman) {
                alert('Please select a foreman before creating a foreman account.');
                return;
            }
            if (shouldCreateForemanAccount && selectedForeman) {
                var fName = selectedForeman.name || selectedForeman.fullName || '';
                var fId = selectedForeman.id || selectedForeman._id || selectedForeman.username || '';
                if (!fName || !fId) {
                    alert('Selected foreman is missing required information (name and ID are required).');
                    return;
                }
            }

            var name = projectName;
            var client = projectClient;
            var locationName = projectLocationName;
            var latitude = document.getElementById('projectLatitude').value;
            var longitude = document.getElementById('projectLongitude').value;
            if (isEdit && snap) {
                if (!latitude && snap.latitude) latitude = snap.latitude;
                if (!longitude && snap.longitude) longitude = snap.longitude;
            }
            var location = { name: locationName, latitude: latitude || null, longitude: longitude || null };
            var budget = document.getElementById('adminProjectBudget').value;
            if (isEdit && snap && !budget) budget = snap.budget || 'KSH 0';
            budget = budget || 'KSH 0';
            var deadline = document.getElementById('adminProjectDeadline') ? document.getElementById('adminProjectDeadline').value : '';
            if (isEdit && snap && !deadline) deadline = snap.deadline || '';
            var assignedForeman = selectedForeman ? {
                name: selectedForeman.name || selectedForeman.fullName || '',
                _id: selectedForeman._id || selectedForeman.id || '',
                id: selectedForeman._id || selectedForeman.id || '',
                email: selectedForeman.email || ''
            } : (isEdit && snap && (snap.foremanName || snap.foremanId) ? {
                name: snap.foremanName || '',
                _id: snap.foremanId || '',
                id: snap.foremanId || '',
                email: ''
            } : null);
            var progress = document.getElementById('adminProjectProgress') ? document.getElementById('adminProjectProgress').value : 0;
            if (isEdit && snap && (progress === '' || progress == null)) progress = snap.progress || 0;
            var status = document.getElementById('adminProjectStatus').value;
            if (isEdit && snap && !status) status = snap.status || 'planning';
            var category = document.getElementById('adminProjectCategory') ? document.getElementById('adminProjectCategory').value : 'Commercial';
            if (isEdit && snap && !category) category = snap.category || 'Commercial';
            var moneyPaid = document.getElementById('adminProjectMoneyPaid') ? document.getElementById('adminProjectMoneyPaid').value : '';
            var moneyUsed = document.getElementById('adminProjectMoneyUsed') ? document.getElementById('adminProjectMoneyUsed').value : '';
            var moneyRemaining = document.getElementById('adminProjectMoneyRemaining') ? document.getElementById('adminProjectMoneyRemaining').value : '';
            var moneyOwed = document.getElementById('adminProjectMoneyOwed') ? document.getElementById('adminProjectMoneyOwed').value : '';
            if (isEdit && snap) {
                if (moneyPaid === '' || moneyPaid == null) moneyPaid = snap.moneyPaid;
                if (moneyUsed === '' || moneyUsed == null) moneyUsed = snap.moneyUsed;
                if (moneyRemaining === '' || moneyRemaining == null) moneyRemaining = snap.moneyRemaining;
                if (moneyOwed === '' || moneyOwed == null) moneyOwed = snap.moneyOwed;
            }
            
            var imageInput = document.getElementById('adminProjectImages');
            var images = imageInput && imageInput.files ? Array.prototype.slice.call(imageInput.files) : [];
            
            var authToken = sessionStorage.getItem('authToken');
            
            // Create FormData for file upload
            var formData = new FormData();
            formData.append('name', name);
            formData.append('client', client);
            formData.append('location', JSON.stringify(location));
            formData.append('budget', budget);
            formData.append('deadline', deadline);
            formData.append('assignedForeman', JSON.stringify(assignedForeman));
            formData.append('progress', progress || 0);
            formData.append('status', status);
            formData.append('category', category);
            formData.append('moneyPaid', moneyPaid);
            formData.append('moneyUsed', moneyUsed);
            formData.append('moneyRemaining', moneyRemaining);
            formData.append('moneyOwed', moneyOwed);
            formData.append('createForemanAccount', shouldCreateForemanAccount);
            
            // Add images to FormData
            images.forEach(function(image) {
                formData.append('images', image);
            });
            
            if (id) {
                // Update existing project
                fetch(window.API_BASE + '/api/projects/' + id, {
                    method: 'PUT',
                    headers: { 'Authorization': 'Bearer ' + authToken },
                    body: formData
                }).then(function(response) {
                    if (!response.ok) throw new Error('Failed to update project');
                    return response.json();
                }).then(function(updatedProject) {
                    alert('Project updated successfully!');
                    window._editingProjectSnapshot = null;
                    renderAdminProjectsTable();
                    if (typeof window.refreshAdminActiveProjectsCount === 'function') window.refreshAdminActiveProjectsCount();
                    projectModal.classList.remove('open');
                }).catch(function(error) {
                    console.error('Update project error:', error);
                    alert('Failed to update project: ' + error.message);
                });
            } else {
                // Create new project
                fetch(window.API_BASE + '/api/projects', {
                    method: 'POST',
                    headers: { 'Authorization': 'Bearer ' + authToken },
                    body: formData
                }).then(function(response) {
                    if (!response.ok) {
                        return response.json().then(function(errData) {
                            throw new Error(errData.error || errData.details || 'Failed to create project');
                        }).catch(function(parseErr) {
                            if (parseErr.message && parseErr.message !== 'Failed to create project') throw parseErr;
                            throw new Error('Failed to create project (status ' + response.status + ')');
                        });
                    }
                    return response.json();
                }).then(function(newProject) {
                    alert('Project created successfully!');
                    renderAdminProjectsTable();
                    if (typeof window.refreshAdminActiveProjectsCount === 'function') window.refreshAdminActiveProjectsCount();
                    projectModal.classList.remove('open');
                }).catch(function(error) {
                    console.error('Create project error:', error);
                    alert('Failed to create project: ' + error.message);
                });
            }

            if (shouldCreateForemanAccount && selectedForeman && !(selectedForeman._id || selectedForeman.approvalStatus === 'approved')) {
                var foremanData = {
                    name: selectedForeman.name || '', username: selectedForeman.id || '',
                    email: selectedForeman.email || ((selectedForeman.id || '').toLowerCase().replace(/\s/g, '') + '@aisconcepts.com'),
                    password: selectedForeman.password || 'Temp123!',
                    role: 'foreman', assignedProjects: [name], phone: selectedForeman.phone || ''
                };
                var authToken = sessionStorage.getItem('authToken');
                fetch(window.API_BASE + '/api/auth/register-employee', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
                    body: JSON.stringify(foremanData)
                }).then(function (response) {
                    if (!response.ok && response.status !== 400) throw new Error('Failed to create foreman account: ' + response.status);
                    return response.json();
                }).then(function () {
                    alert('Project "' + name + '" saved and foreman account created for ' + foremanData.name + '!');
                }).catch(function (error) {
                    alert('There was an issue creating the foreman account: ' + error.message);
                });
            } else if (shouldCreateForemanAccount && selectedForeman && (selectedForeman._id || selectedForeman.approvalStatus === 'approved')) {
                alert('Project "' + name + '" saved. Foreman ' + (selectedForeman.name || '') + ' already has an account.');
            }

            renderAdminProjectsTable();
            projectModal.classList.remove('open');
        });
    }
}

// ===== ADMIN PROJECT HELPERS =====

window.refreshAdminActiveProjectsCount = function () {
    var activeProjectsEl = document.getElementById('activeProjects');
    if (!activeProjectsEl) return Promise.resolve();
    return fetch((window.API_BASE || '') + '/api/projects', {
        headers: { Authorization: 'Bearer ' + (sessionStorage.getItem('authToken') || '') }
    }).then(function (r) {
        if (!r.ok) throw new Error('Failed to load projects');
        return r.json();
    }).then(function (projects) {
        // Client projects only (EnhancedProject via authenticated /api/projects)
        var count = (projects || []).filter(function (p) {
            return adminPortalProjectGroup(p) === 'ongoing';
        }).length;
        activeProjectsEl.textContent = String(count);
        window._clientProjectsCache = projects || [];
        return count;
    }).catch(function (e) {
        console.warn('Could not refresh active projects count:', e);
    });
};

window.populateProjectDropdown = function (selectId) {
    var select = document.getElementById(selectId);
    if (!select) return Promise.resolve();
    var selected = select.value;
    select.innerHTML = '<option value="">Loading projects…</option>';
    return fetch((window.API_BASE || '') + '/api/projects', {
        headers: { Authorization: 'Bearer ' + (sessionStorage.getItem('authToken') || '') }
    }).then(function (r) {
        if (!r.ok) throw new Error('Failed to load projects');
        return r.json();
    }).then(function (projects) {
        window._clientProjectsCache = projects || [];
        select.innerHTML = '<option value="">Select project</option>';
        (projects || []).forEach(function (p) {
            var opt = document.createElement('option');
            opt.value = String(p._id || p.id || '');
            opt.textContent = p.name || p.title || 'Untitled project';
            opt.setAttribute('data-name', p.name || p.title || '');
            select.appendChild(opt);
        });
        if (selected) select.value = selected;
    }).catch(function (err) {
        console.error('populateProjectDropdown:', err);
        select.innerHTML = '<option value="">No projects available</option>';
    });
};

/** Assign an employee onto EnhancedProject so it appears on the employee portal. */
window.assignEmployeeToProjectApi = function (projectId, opts) {
    opts = opts || {};
    var token = sessionStorage.getItem('authToken');
    if (!token || !projectId) return Promise.reject(new Error('Missing project or auth'));
    var body = { duties: opts.duties || '' };
    if (opts.employeeId) body.employeeId = opts.employeeId;
    if (opts.employeeEmail) body.employeeEmail = opts.employeeEmail;
    return fetch((window.API_BASE || '') + '/api/projects/' + encodeURIComponent(projectId) + '/assign-employee', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token
        },
        body: JSON.stringify(body)
    }).then(function (r) {
        return r.json().then(function (data) {
            if (!r.ok) throw new Error(data.error || data.details || 'Assign failed');
            return data;
        });
    });
};

window.getProjectName = function (projectIdOrName) {
    if (!projectIdOrName) return '';
    var cache = window._clientProjectsCache || getStored('portalProjects', []) || [];
    var found = cache.find(function (p) {
        return String(p._id || p.id) === String(projectIdOrName) || p.name === projectIdOrName;
    });
    return found ? (found.name || found.title || String(projectIdOrName)) : String(projectIdOrName);
};

window.editUser = function (userId) {
    var users = __portalCache.portalUsers || [];
    var user = users.find(function (u) { return String(u.id) === String(userId); });
    var modal = document.getElementById('adminUserModal');
    if (!modal) return;
    function fill(u) {
        document.getElementById('adminUserModalTitle').textContent = 'Edit User';
        document.getElementById('adminUserId').value = String(u.id || u._id || '');
        document.getElementById('adminUserName').value = u.name || '';
        document.getElementById('adminUserEmail').value = u.email || '';
        var role = (u.role || 'Client');
        role = role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
        if (role === 'Foreman') role = 'Employee';
        document.getElementById('adminUserRole').value = role === 'Admin' || role === 'Employee' || role === 'Client' ? role : 'Client';
        var st = (u.status || 'Active');
        document.getElementById('adminUserStatus').value = String(st).toLowerCase() === 'inactive' || String(st).toLowerCase() === 'pending' ? 'Inactive' : 'Active';
        modal.classList.add('open');
    }
    if (user) {
        fill(user);
        return;
    }
    fetch((window.API_BASE || '') + '/api/users/' + encodeURIComponent(userId), {
        headers: { Authorization: 'Bearer ' + (sessionStorage.getItem('authToken') || '') }
    }).then(function (r) {
        if (!r.ok) throw new Error('User not found');
        return r.json();
    }).then(function (u) {
        fill({
            id: u._id || u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            status: u.approvalStatus === 'pending' ? 'Inactive' : 'Active'
        });
    }).catch(function () {
        alert('Could not load user details.');
    });
};

window.deleteUser = async function (userId) {
    if (!confirm('Permanently delete this user from the database?')) return;
    var token = sessionStorage.getItem('authToken');
    try {
        var r = await fetch((window.API_BASE || '') + '/api/admin/users/' + encodeURIComponent(userId), {
            method: 'DELETE', headers: { Authorization: 'Bearer ' + token }
        });
        if (!r.ok) {
            var err = await r.json().catch(function () { return {}; });
            alert(err.error || 'Could not delete user.');
            return;
        }
        __portalCache.portalUsers = (__portalCache.portalUsers || []).filter(function (u) { return String(u.id) !== String(userId); });
        renderAdminUsers(document.querySelector('.users-list tbody'), __portalCache.portalUsers);
    } catch (e) {
        alert('Could not delete user.');
    }
};

window.editProject = function (projectId) {
    fetch(window.API_BASE + '/api/projects', {
        headers: { 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') }
    }).then(function (r) {
        if (!r.ok) throw new Error('Failed to load projects');
        return r.json();
    }).then(function (projects) {
        var project = projects.find(function (p) { return String(p._id || p.id) === String(projectId); });
        if (!project) return;
        window.loadClientsForProject(function () {
            var clientSelect = document.getElementById('adminProjectClient');
            if (clientSelect) clientSelect.value = getProjectClientId(project.client);
            window.populateAdminProjectForm(project);
            document.getElementById('adminProjectModal').classList.add('open');
        });
    }).catch(function (error) {
        console.error(error);
        alert('Failed to load project details. Please try again.');
    });
};

window.viewProjectDetails = function (projectId) {
    var isClientPortal = window.location.pathname.indexOf('/client/') !== -1;
    var listUrl = window.API_BASE + '/api/projects' + (isClientPortal ? '?client=true' : '');
    fetch(listUrl, {
        headers: { 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') }
    }).then(function (r) {
        if (!r.ok) throw new Error('Failed to load projects');
        return r.json();
    }).then(function (projects) {
        var project = projects.find(function (p) { return String(p._id || p.id) === String(projectId); });
        var modal = document.getElementById(isClientPortal ? 'clientProjectViewModal' : 'adminViewProjectModal');
        var content = document.getElementById(isClientPortal ? 'clientProjectViewContent' : 'adminViewProjectContent');
        if (!modal || !content) return;
        if (!project) { content.innerHTML = '<p>Project not found.</p>'; modal.classList.add('open'); return; }
        content.innerHTML = buildProjectDetailsHtml(project, {
            showRequestFunds: !isClientPortal,
            hideForeman: isClientPortal,
            isClientView: isClientPortal
        });
        modal.classList.add('open');
    }).catch(function (error) {
        console.error(error);
        alert('Failed to load project details. Please try again.');
    });
};

window.viewProject = function (projectId) {
    var projects = getStored('portalProjects', []);
    var project = projects.find(function (p) { return p.id === projectId; });
    if (!project) return;
    var content = document.getElementById('adminViewProjectContent');
    if (content) {
        content.innerHTML =
            '<p><strong>Name:</strong> ' + escapeHtml(project.name) + '</p>' +
            '<p><strong>Client:</strong> ' + escapeHtml(formatProjectClient(project.client)) + '</p>' +
            '<p><strong>Location:</strong> ' + escapeHtml(formatProjectLocation(project.location) || '-') + '</p>' +
            '<p><strong>Foreman:</strong> ' + escapeHtml(formatProjectForeman(project)) + '</p>' +
            '<p><strong>Budget:</strong> ' + escapeHtml(project.budget || '-') + '</p>' +
            '<p><strong>Progress:</strong> ' + (project.progress || 0) + '%</p>' +
            '<p><strong>Deadline:</strong> ' + escapeHtml(project.deadline || '-') + '</p>' +
            '<p><strong>Status:</strong> ' + escapeHtml(project.status) + '</p>';
        document.getElementById('adminViewProjectModal').classList.add('open');
    }
};

window.viewProjectWorkers = function (projectId) {
    fetch(window.API_BASE + '/api/projects/' + projectId + '/workers', {
        headers: { 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') }
    }).then(function (response) { return response.json(); })
    .then(function (data) {
        var workers = data.workers || [];
        var totalPayroll = workers.reduce(function (sum, w) { return sum + (parseFloat(w.dailyRate || 0)); }, 0);
        var content = document.getElementById('adminViewProjectContent');
        if (!content) return;
        content.innerHTML = '<h3>Workers (' + workers.length + ')</h3>' +
            '<div style="max-height:300px;overflow-y:auto;">' +
            '<table style="width:100%;border-collapse:collapse;">' +
            '<thead><tr><th>Name</th><th>ID</th><th>Phone</th><th>Daily Rate</th><th>Status</th><th>Actions</th></tr></thead>' +
            '<tbody>' +
            (workers.length ? workers.map(function (w) {
                var wid = String(w._id || w.id || '');
                return '<tr>' +
                    '<td>' + escapeHtml(w.name || '-') + '</td>' +
                    '<td>' + escapeHtml(w.nationalId || '-') + '</td>' +
                    '<td>' + escapeHtml(w.phone || '-') + '</td>' +
                    '<td>KSH ' + escapeHtml(String(w.dailyRate || '0')) + '</td>' +
                    '<td><span class="status-badge status-' + escapeHtml(w.status || 'active') + '">' + escapeHtml(w.status || 'Active') + '</span></td>' +
                    '<td>' +
                    '<button type="button" class="btn btn-sm" onclick="adminEditWorker(\'' + escapeAttr(wid) + '\')">Edit</button> ' +
                    '<button type="button" class="btn btn-sm btn-danger" onclick="adminRemoveWorker(\'' + escapeAttr(wid) + '\', \'' + escapeAttr(String(projectId)) + '\')">Remove</button>' +
                    '</td></tr>';
            }).join('') : '<tr><td colspan="6">No workers registered on this project yet.</td></tr>') +
            '</tbody></table>' +
            '<div style="margin-top:20px;"><p><strong>Total Workers:</strong> ' + workers.length + '</p>' +
            '<p><strong>Total Daily Payroll:</strong> KSH ' + totalPayroll.toFixed(2) + '</p></div></div>';
        document.getElementById('adminViewProjectModal').classList.add('open');
    }).catch(function () {
        var content = document.getElementById('adminViewProjectContent');
        if (content) content.innerHTML = '<p>Error loading workers data.</p>';
    });
};

window.adminEditWorker = function (workerId) {
    var token = sessionStorage.getItem('authToken');
    fetch(window.API_BASE + '/api/workers', {
        headers: { Authorization: 'Bearer ' + token }
    }).then(function (r) {
        if (!r.ok) throw new Error('Failed to load workers');
        return r.json();
    }).then(function (data) {
        var worker = (data.workers || []).find(function (w) { return String(w._id || w.id) === String(workerId); });
        if (!worker) throw new Error('Worker not found');
        var phone = prompt('Phone number:', worker.phone || '');
        if (phone === null) return null;
        var rateStr = prompt('Daily rate (KSH):', String(worker.dailyRate || ''));
        if (rateStr === null) return null;
        var dailyRate = parseFloat(rateStr);
        if (isNaN(dailyRate) || dailyRate <= 0) throw new Error('Invalid daily rate');
        return fetch(window.API_BASE + '/api/workers/' + workerId, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + token
            },
            body: JSON.stringify({ phone: phone.trim(), dailyRate: dailyRate })
        });
    }).then(function (response) {
        if (!response) return;
        if (!response.ok) {
            return response.json().catch(function () { return {}; }).then(function (err) {
                throw new Error(err.error || 'Update failed');
            });
        }
        alert('Worker updated.');
        if (typeof loadAdminWorkforceOverview === 'function') loadAdminWorkforceOverview();
    }).catch(function (error) {
        alert(error.message || 'Failed to update worker.');
    });
};

window.adminRemoveWorker = function (workerId, projectId) {
    if (!confirm('Remove this worker from the active roster?')) return;
    fetch(window.API_BASE + '/api/workers/' + workerId, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + sessionStorage.getItem('authToken') }
    }).then(function (r) {
        if (!r.ok) throw new Error('Failed to remove worker');
        alert('Worker removed.');
        if (projectId) viewProjectWorkers(projectId);
        if (typeof loadAdminWorkforceOverview === 'function') loadAdminWorkforceOverview();
        if (typeof renderAdminProjectsTable === 'function') renderAdminProjectsTable();
    }).catch(function (error) {
        alert(error.message || 'Failed to remove worker.');
    });
};

async function loadAdminWorkforceOverview() {
    var token = sessionStorage.getItem('authToken');
    if (!token) return;
    try {
        var workersRes = await fetch((window.API_BASE || '') + '/api/workers', {
            headers: { Authorization: 'Bearer ' + token }
        });
        var workers = [];
        if (workersRes.ok) {
            var wdata = await workersRes.json();
            workers = wdata.workers || [];
        }
        var totalWorkersEl = document.getElementById('totalWorkers');
        if (totalWorkersEl) totalWorkersEl.textContent = String(workers.length);

        var tbody = document.getElementById('adminWorkersTableBody');
        if (tbody) {
            tbody.innerHTML = workers.length ? workers.map(function (w) {
                var wid = String(w._id || w.id || '');
                var photo = (w.faceData && w.faceData.faceImage) ||
                    ('https://ui-avatars.com/api/?name=' + encodeURIComponent(w.name || 'W') + '&background=20c4b4&color=fff&size=40');
                var optimizedPhoto = typeof ImageOptimizer !== 'undefined' && ImageOptimizer.optimizeImageUrl ? ImageOptimizer.optimizeImageUrl(photo, 'WORKER') : photo;
                return '<tr>' +
                    '<td><img src="' + escapeAttr(optimizedPhoto) + '" alt="' + escapeAttr(w.name || 'Worker avatar') + '" width="36" height="36" loading="lazy" style="width:36px;height:36px;border-radius:50%;object-fit:cover;"></td>' +
                    '<td>' + escapeHtml(w.name || '') + '</td>' +
                    '<td>' + escapeHtml(w.nationalId || '-') + '</td>' +
                    '<td>' + escapeHtml(w.phone || '-') + '</td>' +
                    '<td>' + escapeHtml(w.email || '-') + '</td>' +
                    '<td>KSH ' + escapeHtml(String(w.dailyRate || 0)) + '</td>' +
                    '<td>' + (w.assignedProjects ? w.assignedProjects.length : 0) + '</td>' +
                    '<td>' + (w.createdAt ? new Date(w.createdAt).toLocaleDateString() : '-') + '</td>' +
                    '<td><span class="status-badge status-' + escapeHtml(w.status || 'active') + '">' + escapeHtml(w.status || 'active') + '</span></td>' +
                    '<td>' +
                    '<button type="button" class="btn-icon" onclick="adminEditWorker(\'' + escapeAttr(wid) + '\')"><i class="fas fa-edit"></i></button> ' +
                    '<button type="button" class="btn-icon" onclick="adminRemoveWorker(\'' + escapeAttr(wid) + '\')"><i class="fas fa-trash"></i></button>' +
                    '</td></tr>';
            }).join('') : '<tr><td colspan="10">No workers yet. Foremen register workers on their assigned sites.</td></tr>';
        }

        var statsRes = await fetch((window.API_BASE || '') + '/api/attendance/stats', {
            headers: { Authorization: 'Bearer ' + token }
        });
        if (statsRes.ok) {
            var stats = await statsRes.json();
            var presentEl = document.getElementById('presentToday');
            var absentEl = document.getElementById('absentToday');
            var lateEl = document.getElementById('lateToday');
            var todayAttendanceEl = document.getElementById('todayAttendance');
            if (presentEl) presentEl.textContent = String(stats.present || 0);
            if (absentEl) absentEl.textContent = String(stats.absent || 0);
            if (lateEl) lateEl.textContent = String(stats.late || 0);
            if (todayAttendanceEl) todayAttendanceEl.textContent = String((stats.present || 0) + (stats.late || 0));
        }

        var payrollRes = await fetch((window.API_BASE || '') + '/api/payroll/stats', {
            headers: { Authorization: 'Bearer ' + token }
        });
        if (payrollRes.ok) {
            var payroll = await payrollRes.json();
            var payrollEl = document.getElementById('monthlyPayroll') || document.getElementById('adminMonthlyPayroll');
            if (payrollEl) payrollEl.textContent = 'KSH ' + Number(payroll.monthlyPayroll || payroll.totalPayroll || 0).toLocaleString();
        }

        var projRes = await fetch((window.API_BASE || '') + '/api/projects', {
            headers: { Authorization: 'Bearer ' + token }
        });
        if (projRes.ok) {
            var projects = await projRes.json();
            var list = Array.isArray(projects) ? projects : [];
            var activeSitesEl = document.getElementById('activeSites');
            if (activeSitesEl) {
                var activeCount = list.filter(function (p) {
                    var s = String(p.status || '').toLowerCase();
                    return s === 'active' || s === 'ongoing' || s === 'planning' || s === 'in-progress';
                }).length;
                activeSitesEl.textContent = String(activeCount || list.length);
            }
        }
    } catch (e) {
        console.warn('loadAdminWorkforceOverview:', e);
    }
}

window.deleteProject = function (projectId) {
    if (!confirm('Are you sure you want to delete this project? This action cannot be undone.')) return;
    var authToken = sessionStorage.getItem('authToken');
    console.log('Deleting project with ID:', projectId);
    
    // First check if project exists in database
    fetch(window.API_BASE + '/api/projects/' + projectId, {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + authToken }
    }).then(function (response) {
        if (!response.ok) {
            if (response.status === 404) {
                // Project not in database, clear from localStorage only
                console.log('Project not in database, clearing from localStorage');
                var projects = getStored('portalProjects', []);
                setStored('portalProjects', projects.filter(function (p) { return String(p._id || p.id) !== String(projectId); }));
                renderAdminProjectsTable();
                alert('Project removed from local storage (not found in database).');
                return;
            }
            throw new Error('Failed to verify project existence');
        }
        return response.json();
    }).then(function (project) {
        if (!project) return; // Already handled in 404 case
        console.log('Project found, proceeding with deletion:', project.name);
        // Project exists, now delete it
        return fetch(window.API_BASE + '/api/projects/' + projectId, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken }
        });
    }).then(function (response) {
        if (!response) return; // Already handled
        console.log('Delete response status:', response.status);
        if (!response.ok) {
            return response.json().then(function (err) {
                throw new Error(err.error || 'Failed to delete project');
            });
        }
        return response.json();
    }).then(function () {
        var projects = getStored('portalProjects', []);
        setStored('portalProjects', projects.filter(function (p) { return String(p._id || p.id) !== String(projectId); }));
        renderAdminProjectsTable();
        if (typeof window.refreshAdminActiveProjectsCount === 'function') window.refreshAdminActiveProjectsCount();
        alert('Project deleted successfully!');
    }).catch(function (error) {
        console.error('Delete project error:', error);
        alert('Failed to delete project: ' + error.message);
    });
};

window.openRequestFundsModal = function (projectId) {
    var projects = getStored('portalProjects', []);
    var project = projects.find(function (p) { return String(p.id) === String(projectId); });
    if (!project) return;
    var modal = document.getElementById('adminRequestFundsModal');
    if (!modal) return;
    var projEl = document.getElementById('requestFundsProject');
    if (projEl) { projEl.value = project.name || ''; projEl.setAttribute('data-project-id', projectId); }
    var today = new Date().toISOString().split('T')[0];
    var dueDateEl = document.getElementById('requestFundsDueDate');
    if (dueDateEl) dueDateEl.setAttribute('min', today);
    var viewModal = document.getElementById('adminViewProjectModal');
    if (viewModal) viewModal.classList.remove('open');
    modal.classList.add('open');
};

window.openAdminBroadcastModal = function (projectId) {
    var projects = getStored('portalProjects', []);
    var p = projects.find(function (x) { return String(x.id) === String(projectId); });
    if (!p) return;
    var modal = document.getElementById('adminBroadcastModal');
    if (!modal) return;
    document.getElementById('broadcastProjectId').value = p.id;
    document.getElementById('broadcastProjectName').value = p.name || '';
    var clientEmailEl = document.getElementById('broadcastClientEmail');
    if (clientEmailEl) clientEmailEl.value = (p.client && p.client.indexOf('@') !== -1) ? p.client : '';
    document.getElementById('broadcastMessage').value = '';
    var imgs = document.getElementById('broadcastImages');
    if (imgs) imgs.value = '';
    modal.classList.add('open');
};

window.openAssignEmployeeModal = function (projectId) {
    var modal = document.getElementById('assignEmployeeModal');
    if (!modal) return;
    
    // Load project details
    fetch(window.API_BASE + '/api/projects/' + projectId, {
        headers: { 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') }
    }).then(function (response) {
        if (!response.ok) throw new Error('Failed to load project');
        return response.json();
    }).then(function (project) {
        document.getElementById('assignEmployeeProjectId').value = projectId;
        document.getElementById('assignEmployeeProjectName').value = project.name || '';
        
        // Load employees
        return fetch(window.API_BASE + '/api/admin/users?role=employee', {
            headers: { 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') }
        });
    }).then(function (response) {
        if (!response.ok) throw new Error('Failed to load employees');
        return response.json();
    }).then(function (employees) {
        var employeeSelect = document.getElementById('assignEmployeeSelect');
        employeeSelect.innerHTML = '<option value="">Select an employee</option>';
        employees.forEach(function (employee) {
            var option = document.createElement('option');
            option.value = employee._id || employee.id;
            option.textContent = employee.name + ' (' + employee.email + ')';
            option.setAttribute('data-email', employee.email || '');
            employeeSelect.appendChild(option);
        });
        
        modal.classList.add('open');
    }).catch(function (error) {
        console.error('Error loading data:', error);
        alert('Failed to load data. Please try again.');
    });
};

window.viewProjectEmployees = function (projectId) {
    var modal = document.getElementById('viewProjectEmployeesModal');
    var content = document.getElementById('viewProjectEmployeesContent');
    if (!modal || !content) return;
    
    fetch(window.API_BASE + '/api/projects/' + projectId, {
        headers: { 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') }
    }).then(function (response) {
        if (!response.ok) throw new Error('Failed to load project');
        return response.json();
    }).then(function (project) {
        var employees = project.assignedEmployees || [];
        if (employees.length === 0) {
            content.innerHTML = '<p style="text-align:center;padding:20px;">No employees assigned to this project yet.</p>';
        } else {
            content.innerHTML = '<table class="data-table"><thead><tr><th>Employee Name</th><th>Duties</th><th>Assigned Date</th><th>Actions</th></tr></thead><tbody>' +
                employees.map(function (assignment) {
                    return '<tr>' +
                        '<td>' + escapeHtml(assignment.employeeName || '') + '</td>' +
                        '<td>' + escapeHtml(assignment.duties || '-') + '</td>' +
                        '<td>' + (assignment.assignedAt ? new Date(assignment.assignedAt).toLocaleDateString() : '-') + '</td>' +
                        '<td>' +
                        '<button class="btn-icon" onclick="removeEmployeeFromProject(\'' + projectId + '\',\'' + assignment.employeeId + '\')" title="Remove"><i class="fas fa-trash"></i></button>' +
                        '</td></tr>';
                }).join('') + '</tbody></table>';
        }
        modal.classList.add('open');
    }).catch(function (error) {
        console.error('Error loading employees:', error);
        alert('Failed to load employees. Please try again.');
    });
};

window.removeEmployeeFromProject = function (projectId, employeeId) {
    if (!confirm('Are you sure you want to remove this employee from the project?')) return;
    
    fetch(window.API_BASE + '/api/projects/' + projectId + '/employees/' + employeeId, {
        method: 'DELETE',
        headers: { 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') }
    }).then(function (response) {
        if (!response.ok) throw new Error('Failed to remove employee');
        return response.json();
    }).then(function () {
        alert('Employee removed successfully!');
        viewProjectEmployees(projectId);
        renderAdminProjectsTable();
    }).catch(function (error) {
        console.error('Error removing employee:', error);
        alert('Failed to remove employee. Please try again.');
    });
};

// Assign Employee Form Submission
var assignEmployeeForm = document.getElementById('assignEmployeeForm');
if (assignEmployeeForm) {
    assignEmployeeForm.classList.remove('ajax-form');
    assignEmployeeForm.addEventListener('submit', function (e) {
        e.preventDefault();

        var projectId = document.getElementById('assignEmployeeProjectId').value;
        var employeeSelect = document.getElementById('assignEmployeeSelect');
        var employeeId = employeeSelect ? employeeSelect.value : '';
        var duties = document.getElementById('assignEmployeeDuties').value;
        var projectName = document.getElementById('assignEmployeeProjectName').value;

        if (!employeeId) {
            alert('Please select an employee');
            return;
        }

        fetch(window.API_BASE + '/api/projects/' + projectId + '/assign-employee', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + sessionStorage.getItem('authToken')
            },
            body: JSON.stringify({
                employeeId: employeeId,
                duties: duties
            })
        }).then(function (response) {
            return response.json().then(function (data) {
                if (!response.ok) throw new Error(data.error || data.details || 'Failed to assign employee');
                return data;
            });
        }).then(function (data) {
            var selectedOpt = employeeSelect && employeeSelect.selectedOptions[0];
            var employeeEmail = selectedOpt ? (selectedOpt.getAttribute('data-email') || '') : '';
            if (!employeeEmail && selectedOpt && selectedOpt.textContent) {
                var m = selectedOpt.textContent.match(/\(([^)]+)\)/);
                if (m) employeeEmail = m[1].trim();
            }
            var row = data.assignment || {
                project: projectName,
                employeeEmail: employeeEmail,
                notes: duties,
                due: '',
                deadline: ''
            };
            var assignments = getStored('assignments', []);
            var idx = assignments.findIndex(function (a) {
                return String(a.project) === String(row.project) &&
                    String(a.employeeEmail || '').toLowerCase() === String(row.employeeEmail || '').toLowerCase();
            });
            if (idx >= 0) assignments[idx] = Object.assign({}, assignments[idx], row);
            else assignments.push(row);
            setStored('assignments', assignments);
            alert('Employee assigned successfully!');
            document.getElementById('assignEmployeeModal').classList.remove('open');
            assignEmployeeForm.reset();
            renderAdminProjectsTable();
        }).catch(function (error) {
            console.error('Error assigning employee:', error);
            alert('Failed to assign employee: ' + (error.message || 'Please try again.'));
        });
    });
}

window.adminAssignProjectPrefill = function (projectName, clientEmail) {
    navigatePortalSection('admin-assignments', {});
    var sel = document.getElementById('assignProjectName');
    if (sel && projectName) {
        var opt = Array.prototype.slice.call(sel.options).find(function (o) { return o.value === projectName; });
        if (!opt) {
            var o = document.createElement('option');
            o.value = projectName; o.textContent = projectName;
            sel.appendChild(o);
        }
        sel.value = projectName;
    }
    var ce = document.getElementById('assignClientEmail');
    if (ce && clientEmail) ce.value = clientEmail;
};

window.adminInvoicePrefill = function (client, projectName) {
    var modal = document.getElementById('adminInvoiceModal');
    var invClient = document.getElementById('invClient');
    var invProject = document.getElementById('invProject');
    if (invClient) invClient.value = client || '';
    if (invProject) invProject.value = projectName || '';
    if (modal) modal.classList.add('open');
};

window.openProjectInquiryModal = function (projectId, projectName) {
    var modal = document.getElementById('clientProjectInquiryModal');
    if (!modal) return;
    document.getElementById('inquiryProjectId').value = projectId;
    document.getElementById('inquiryProjectName').value = projectName;
    modal.classList.add('open');
};

// ===== RENDER HELPERS =====

function renderAdminUsers(tbody, users) {
    if (!tbody) return;
    var list = users && users.length ? users : [];
    tbody.innerHTML = list.length ? list.map(function (user) {
        var rid = String(user.id).replace(/'/g, "\\'");
        return '<tr>' +
            '<td>' + escapeHtml(user.name || '') + '</td>' +
            '<td>' + escapeHtml(user.email || '') + '</td>' +
            '<td><span class="user-role role-' + String(user.role || '').toLowerCase().replace(/\s+/g, '') + '">' + escapeHtml(user.role || '') + '</span></td>' +
            '<td><span class="status-badge status-' + String(user.status || 'Active').toLowerCase().replace(/\s+/g, '') + '">' + escapeHtml(user.status || 'Active') + '</span></td>' +
            '<td>' + (user.lastLogin && user.lastLogin !== '-' ? new Date(user.lastLogin).toLocaleString() : user.lastLogin || '-') + '</td>' +
            '<td>' +
            '<button type="button" class="btn-icon" onclick="editUser(\'' + rid + '\')"><i class="fas fa-edit"></i></button> ' +
            '<button type="button" class="btn-icon" onclick="deleteUser(\'' + rid + '\')"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="6">No users yet. Approved clients and employees appear here after registration.</td></tr>';
}

function adminPortalProjectGroup(p) {
    var s = (p.status || '').toLowerCase();
    if (s.indexOf('complete') !== -1) return 'completed';
    if (s === 'pending' || s === 'review') return 'pending';
    return 'ongoing';
}

function renderAdminProjects(tbody, projects) {
    if (!tbody) return;
    __portalCache.portalProjects = projects && projects.length ? projects : getStored('portalProjects', []);
    window.renderAdminProjectsTable();
}

window.renderAdminProjectsTable = function () {
    var tbody = document.querySelector('.admin-projects tbody');
    if (!tbody) return;
    fetch(window.API_BASE + '/api/projects', {
        headers: { 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') }
    }).then(function (response) {
        if (!response.ok) throw new Error('Failed to load projects');
        return response.json();
    }).then(function (projects) {
        window._clientProjectsCache = projects || [];
        // Clear localStorage projects that aren't in database
        var localProjects = getStored('portalProjects', []);
        var validLocalProjects = localProjects.filter(function(lp) {
            return projects.some(function(dbProject) {
                return String(dbProject._id) === String(lp._id || lp.id);
            });
        });
        if (validLocalProjects.length !== localProjects.length) {
            setStored('portalProjects', validLocalProjects);
        }
        // Keep dashboard Active Projects in sync with client projects list
        if (typeof window.refreshAdminActiveProjectsCount === 'function') {
            var activeProjectsEl = document.getElementById('activeProjects');
            if (activeProjectsEl) {
                activeProjectsEl.textContent = String((projects || []).filter(function (p) {
                    return adminPortalProjectGroup(p) === 'ongoing';
                }).length);
            }
        }
        
        var f = window._adminProjectFilter || 'all';
        var filtered = f === 'all' ? projects : projects.filter(function (p) { return adminPortalProjectGroup(p) === f; });
        if (!projects.length) {
            tbody.innerHTML = '<tr><td colspan="10">No projects in this filter.</td></tr>';
            return;
        }
        tbody.innerHTML = filtered.map(function (project) {
            var st = (project.status || 'Active').toLowerCase().replace(/\s+/g, '-');
            var idStr = escapeAttr(String(project._id || project.id));
            var nameEsc = escapeAttr(project.name || '');
            var locStr = formatProjectLocation(project.location);
            var clientStr = formatProjectClient(project.client);
            var foremanStr = formatProjectForeman(project);
            var employeeCount = Array.isArray(project.assignedEmployees)
                ? project.assignedEmployees.length
                : (project.employeeCount || 0);
            return '<tr>' +
                '<td>' + escapeHtml(project.name || '') + '</td>' +
                '<td>' + escapeHtml(clientStr) + '</td>' +
                '<td>' + escapeHtml(locStr) + '</td>' +
                '<td>' + escapeHtml(foremanStr) + '</td>' +
                '<td><a href="#" onclick="viewProjectWorkers(\'' + idStr + '\'); return false;" title="View Workers">' + (project.workerCount || (project.workers ? project.workers.length : 0) || 0) + ' workers</a></td>' +
                '<td><a href="#" onclick="viewProjectEmployees(\'' + idStr + '\'); return false;" title="View Employees">' + employeeCount + ' employees</a></td>' +
                '<td><div style="width:100px;"><div class="progress-bar"><div class="progress-fill" style="width:' + (project.progress || 0) + '%"></div></div></td>' +
                '<td>' + escapeHtml(adminPortalProjectGroup(project) === 'completed' ? '-' : project.deadline || '') + '</td>' +
                '<td><span class="status-badge status-' + st + '">' + escapeHtml(project.status || 'Active') + '</span></td>' +
                '<td>' +
                '<div class="action-buttons-container">' +
                '<button type="button" class="btn-icon assign" title="Assign Employee" onclick="openAssignEmployeeModal(\'' + idStr + '\')"><i class="fas fa-user-plus"></i></button>' +
                '<button type="button" class="btn-icon view" title="View Details" onclick="viewProjectDetails(\'' + idStr + '\')"><i class="fas fa-eye"></i></button>' +
                '<button type="button" class="btn-icon edit" title="Edit Project" onclick="editProject(\'' + idStr + '\')"><i class="fas fa-edit"></i></button>' +
                '<button type="button" class="btn-icon delete" title="Delete Project" onclick="deleteProject(\'' + idStr + '\')"><i class="fas fa-trash"></i></button>' +
                '</div></td></tr>';
        }).join('');
    }).catch(function () {
        tbody.innerHTML = '<tr><td colspan="10" style="color:#ff6b6b;">Error loading projects. Please refresh the page.</td></tr>';
    });
};

function renderAdminInvoices(tbody) {
    if (!tbody) return;
    var invoices = getStored('portalInvoices', null);
    if (!invoices || !invoices.length) {
        tbody.innerHTML = '<tr><td colspan="7">No invoices yet. Create them from the Invoices section.</td></tr>';
        return;
    }
    tbody.innerHTML = invoices.map(function (inv) {
        return '<tr>' +
            '<td>' + escapeHtml(inv.number) + '</td>' +
            '<td>' + escapeHtml(inv.client) + '</td>' +
            '<td>' + escapeHtml(inv.project || '-') + '</td>' +
            '<td>' + escapeHtml(inv.amount) + '</td>' +
            '<td>' + escapeHtml(inv.dueDate) + '</td>' +
            '<td><span class="status-badge status-' + escapeHtml((inv.status || 'Pending').toLowerCase()) + '">' + escapeHtml(inv.status) + '</span></td>' +
            '<td>' +
            '<button class="btn-icon" onclick="viewInvoice(\'' + escapeAttr(inv.number) + '\')"><i class="fas fa-eye"></i></button> ' +
            '<button class="btn-icon" onclick="editInvoice(\'' + escapeAttr(inv.number) + '\')"><i class="fas fa-edit"></i></button>' +
            '</td></tr>';
    }).join('');
}

function editInvoice(invoiceNumber) {
    var invoices = getStored('portalInvoices', []);
    var inv = invoices.find(function (i) { return i.number === invoiceNumber; });
    if (!inv) return;
    document.getElementById('invEditNumber').value = inv.number;
    document.getElementById('invEditNumberDisplay').value = inv.number;
    document.getElementById('invEditClient').value = inv.client || '';
    document.getElementById('invEditProject').value = inv.project || '';
    document.getElementById('invEditAmount').value = inv.amount || '';
    document.getElementById('invEditDueDate').value = inv.dueDate || '';
    document.getElementById('invEditStatus').value = inv.status || 'Pending';
    document.getElementById('adminInvoiceEditModal').classList.add('open');
}

function viewInvoice(invoiceNumber) {
    var path = window.location.pathname || '';
    if (path.includes('/client/')) {
        var invoices = getStored('clientInvoices', []);
        var inv = invoices.find(function (i) {
            return i.number === invoiceNumber || i.invoiceNumber === invoiceNumber || String(i.id) === String(invoiceNumber) || String(i._id) === String(invoiceNumber);
        });
        var content = document.getElementById('clientInvoiceViewContent');
        var modal = document.getElementById('clientInvoiceViewModal');
        if (content && modal) {
            content.innerHTML = inv ? (
                '<table class="invoice-view-table">' +
                '<tr><th>Invoice #</th><td>' + escapeHtml(inv.number || '') + '</td></tr>' +
                '<tr><th>Amount</th><td>' + escapeHtml(inv.amount || '') + '</td></tr>' +
                '<tr><th>Date</th><td>' + escapeHtml(inv.date || '') + '</td></tr>' +
                '<tr><th>Status</th><td><span class="status-badge status-' + escapeHtml((inv.status || 'pending').toLowerCase()) + '">' + escapeHtml(inv.status || '') + '</span></td></tr>' +
                (inv.client ? '<tr><th>Client</th><td>' + escapeHtml(inv.client) + '</td></tr>' : '') +
                (inv.project ? '<tr><th>Project</th><td>' + escapeHtml(inv.project) + '</td></tr>' : '') +
                '</table>'
            ) : '<p>Invoice not found.</p>';
            var actionsEl = document.getElementById('clientInvoiceViewActions');
            if (actionsEl && inv) {
                actionsEl.innerHTML = '<button type="button" class="btn btn-primary" onclick="downloadClientInvoice(\'' + escapeAttr(inv.number || '') + '\')"><i class="fas fa-download"></i> Download Invoice</button>';
            } else if (actionsEl) actionsEl.innerHTML = '';
            modal.classList.add('open');
        }
    } else if (path.includes('/admin/')) {
        var invoices = getStored('portalInvoices', []);
        var inv = invoices.find(function (i) { return i.number === invoiceNumber; });
        var content = document.getElementById('adminInvoiceViewContent');
        var modal = document.getElementById('adminInvoiceViewModal');
        if (content && modal) {
            content.innerHTML = inv ? (
                '<table class="invoice-view-table">' +
                '<tr><th>Invoice #</th><td>' + escapeHtml(inv.number || '') + '</td></tr>' +
                '<tr><th>Client</th><td>' + escapeHtml(inv.client || '') + '</td></tr>' +
                '<tr><th>Project</th><td>' + escapeHtml(inv.project || '-') + '</td></tr>' +
                '<tr><th>Amount</th><td>' + escapeHtml(inv.amount || '') + '</td></tr>' +
                '<tr><th>Due Date</th><td>' + escapeHtml(inv.dueDate || '') + '</td></tr>' +
                '<tr><th>Status</th><td><span class="status-badge status-' + escapeHtml((inv.status || 'pending').toLowerCase()) + '">' + escapeHtml(inv.status || '') + '</span></td></tr>' +
                '</table>'
            ) : '<p>Invoice not found.</p>';
            modal.classList.add('open');
        }
    }
}

function downloadDocument(docName) {
    var docs = getStored('clientDocuments', []);
    var doc = docs.find(function (d) {
        return d.name === docName || String(d.id) === String(docName) || String(d._id) === String(docName) || d.fileName === docName;
    });
    var href = doc && (doc.url || doc.filePath || doc.data);
    if (href) {
        try {
            var a = document.createElement('a');
            a.href = href;
            a.download = (doc && (doc.name || doc.fileName)) || docName || 'document';
            a.target = '_blank';
            a.rel = 'noopener';
            a.click();
        } catch (e) { window.open(href, '_blank'); }
    } else {
        alert('No file data available for download');
    }
}

function downloadClientInvoice(invoiceNumber) {
    var invoices = getStored('clientInvoices', []);
    var inv = invoices.find(function (i) {
        return i.number === invoiceNumber || i.invoiceNumber === invoiceNumber || String(i.id) === String(invoiceNumber) || String(i._id) === String(invoiceNumber);
    });
    if (!inv) return;
    var text = 'Invoice ' + (inv.number || inv.invoiceNumber || '') + '\nAmount: ' + (inv.amount || '') + '\nDate: ' + (inv.date || inv.dueDate || '') + '\nStatus: ' + (inv.status || '') + '\n' + (inv.project ? 'Project: ' + inv.project + '\n' : '');
    var blob = new Blob([text], { type: 'text/plain' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'invoice-' + (inv.number || inv.invoiceNumber || 'inv') + '.txt';
    a.click();
    URL.revokeObjectURL(a.href);
}

function editTimeEntry(entryId) {
    var entries = getStored('employeeTimeEntries', []);
    var entry = entries[entryId];
    if (!entry) return;
    var modal = document.getElementById('employeeTimeEditModal');
    if (document.getElementById('timeEditIndex')) document.getElementById('timeEditIndex').value = entryId;
    if (document.getElementById('timeEditDate')) document.getElementById('timeEditDate').value = entry.date || '';
    if (document.getElementById('timeEditProject')) document.getElementById('timeEditProject').value = entry.project || '';
    if (document.getElementById('timeEditDescription')) document.getElementById('timeEditDescription').value = entry.description || '';
    if (document.getElementById('timeEditHours')) document.getElementById('timeEditHours').value = entry.hours || '';
    if (modal) modal.classList.add('open');
}

// ===== ASSIGNMENTS =====

function renderAssignments(tbody, assignments, hideEmployeeColumn) {
    if (!tbody) return;
    if (hideEmployeeColumn && tbody.id === 'employeeAssignmentsBody') {
        renderEmployeeAssignmentsTable(tbody, assignments);
        return;
    }
    tbody.innerHTML = assignments.map(function (a) {
        return '<tr>' +
            '<td>' + escapeHtml(a.project) + '</td>' +
            (hideEmployeeColumn ? '' : '<td>' + escapeHtml(a.employeeEmail) + '</td>') +
            '<td>' + escapeHtml(a.due || '-') + '</td>' +
            '<td>' + escapeHtml(a.deadline || a.due || '-') + '</td>' +
            '<td>' + escapeHtml(a.notes || '-') + '</td>' +
            '</tr>';
    }).join('');
}

function getEmployeeAssignmentStatus() { return getStored('employeeAssignmentStatus', {}) || {}; }
function setEmployeeAssignmentStatus(map) { setStored('employeeAssignmentStatus', map); }

function renderEmployeeAssignmentsTable(tbody, assignments) {
    if (!tbody || tbody.id !== 'employeeAssignmentsBody') return;
    var statusMap = getEmployeeAssignmentStatus();
    var filter = window._employeeProjectFilter || 'all';
    function timelineText(dueStr) {
        if (!dueStr) return '-';
        var d = new Date(dueStr);
        var now = new Date();
        var days = Math.ceil((d - now) / (24 * 60 * 60 * 1000));
        if (days < 0) return 'Overdue';
        if (days === 0) return 'Due today';
        if (days === 1) return 'Due tomorrow';
        return 'Due in ' + days + ' days';
    }
    var filtered = assignments.filter(function (a) {
        var key = (a.project || '') + '|' + (a.employeeEmail || '');
        var st = statusMap[key] || 'not-started';
        if (filter === 'all') return true;
        if (filter === 'not-started' || filter === 'assigned') return st === 'not-started';
        if (filter === 'active') return st === 'active';
        if (filter === 'completed') return st === 'completed';
        return true;
    });
    tbody.innerHTML = filtered.map(function (a) {
        var key = (a.project || '') + '|' + (a.employeeEmail || '');
        var st = statusMap[key] || 'not-started';
        var keyEsc = escapeAttr(key);
        var projEsc = escapeAttr(a.project || '');
        var timeline = timelineText(a.deadline || a.due);
        var action = st === 'not-started'
            ? '<button type="button" class="btn btn-sm btn-primary" onclick="startAssignment(\'' + keyEsc + '\')">Start</button>'
            : st === 'active'
                ? '<span class="status-badge status-pending">In progress</span> <button type="button" class="btn btn-sm btn-secondary" onclick="completeAssignment(\'' + keyEsc + '\')">Mark done</button>'
                : '<span class="status-badge status-paid">Done</span>';
        var updBtn = st !== 'completed' ? ' <button type="button" class="btn btn-sm btn-secondary" onclick="openEmployeeProgressModal(\'' + projEsc + '\')"><i class="fas fa-upload"></i> Progress</button>' : '';
        return '<tr><td>' + escapeHtml(a.project || '') + '</td><td>' + escapeHtml(a.due || '-') + '</td><td>' + escapeHtml(a.deadline || a.due || '-') + '</td><td>' + timeline + '</td><td>' + escapeHtml(a.notes || '-') + '</td><td>' + action + updBtn + '</td></tr>';
    }).join('');
}

window.openEmployeeProgressModal = function (projectName) {
    var el = document.getElementById('taskUpdateProjectLabel');
    if (el) el.textContent = projectName || '';
    var hid = document.getElementById('taskUpdateProjectName');
    if (hid) hid.value = projectName || '';
    var ta = document.getElementById('taskUpdateDescription');
    if (ta) ta.value = '';
    var fi = document.getElementById('taskUpdateImages');
    if (fi) fi.value = '';
    var modal = document.getElementById('employeeTaskUpdateModal');
    if (modal) modal.classList.add('open');
};

window.startAssignment = function (key) {
    var map = getEmployeeAssignmentStatus();
    map[key] = 'active';
    setEmployeeAssignmentStatus(map);
    var cu = JSON.parse(sessionStorage.getItem('currentUser') || '{}');
    var path = window.location.pathname || '';
    if (path.includes('/employee/')) {
        var assignments = getStored('assignments', []).filter(function (a) { return a.employeeEmail === cu.email; });
        renderEmployeeAssignmentsTable(document.getElementById('employeeAssignmentsBody'), assignments);
        if (typeof renderEmployeeOngoingForUpdate === 'function') renderEmployeeOngoingForUpdate();
        if (typeof loadEmployeeDashboard === 'function') loadEmployeeDashboard();
    }
};

window.completeAssignment = function (key) {
    var map = getEmployeeAssignmentStatus();
    map[key] = 'completed';
    setEmployeeAssignmentStatus(map);
    var cu = JSON.parse(sessionStorage.getItem('currentUser') || '{}');
    var path = window.location.pathname || '';
    if (path.includes('/employee/')) {
        var assignments = getStored('assignments', []).filter(function (a) { return a.employeeEmail === cu.email; });
        renderEmployeeAssignmentsTable(document.getElementById('employeeAssignmentsBody'), assignments);
        if (typeof renderEmployeeOngoingForUpdate === 'function') renderEmployeeOngoingForUpdate();
        if (typeof loadEmployeeDashboard === 'function') loadEmployeeDashboard();
    }
};

// ===== MESSAGES =====

function renderMessagesAsCards(container, messages) {
    if (!container) return;
    container.innerHTML = messages.slice().reverse().map(function (m) {
        return '<div class="message-card">' +
            '<div class="message-from">' + escapeHtml(m.from) + ' \u2192 ' + escapeHtml(m.to) + '</div>' +
            '<div class="message-meta">' + (m.project ? 'Project: ' + escapeHtml(m.project) + ' \xb7 ' : '') + (m.timestamp ? new Date(m.timestamp).toLocaleString() : '') + '</div>' +
            '<div class="message-body">' + escapeHtml(m.body) + '</div>' +
            '</div>';
    }).join('') || '<p class="empty-state">No messages yet.</p>';
}

// ===== EMPLOYEE PORTAL =====

function syncEmployeeAssignmentsFromApi(currentUser, callback) {
    if (!currentUser || !currentUser.email) {
        if (callback) callback([]);
        return Promise.resolve([]);
    }
    var token = sessionStorage.getItem('authToken');
    if (!token) {
        var stored = getStored('assignments', []).filter(function (a) {
            return a.employeeEmail && a.employeeEmail.toLowerCase() === currentUser.email.toLowerCase();
        });
        if (callback) callback(stored);
        return Promise.resolve(stored);
    }
    return fetch((window.API_BASE || '') + '/api/projects', {
        headers: { Authorization: 'Bearer ' + token }
    }).then(function (r) {
        if (!r.ok) throw new Error('Failed to load projects');
        return r.json();
    }).then(function (projects) {
        var uid = String(currentUser._id || currentUser.id || '');
        var emailLc = String(currentUser.email || '').toLowerCase();
        var fromApi = [];
        (projects || []).forEach(function (p) {
            if (!p) return;
            // Skip public website portfolio items (title/slug only)
            if (!p.name && p.title && !Array.isArray(p.assignedEmployees)) return;
            var projectName = p.name || p.title || '';
            if (!projectName) return;

            var matched = (p.assignedEmployees || []).filter(function (a) {
                if (!a) return false;
                var eid = a.employeeId && typeof a.employeeId === 'object'
                    ? String(a.employeeId._id || a.employeeId.id || '')
                    : String(a.employeeId || '');
                if (uid && eid && eid === uid) return true;
                if (a.employeeEmail && String(a.employeeEmail).toLowerCase() === emailLc) return true;
                return false;
            });

            // Employee /api/projects is already scoped — show project even if ID field mismatched
            if (!matched.length && currentUser.role === 'employee' && p.name) {
                matched = [{ duties: '' }];
            }

            matched.forEach(function (a) {
                var deadline = p.endDate ? new Date(p.endDate).toISOString().slice(0, 10) : '';
                fromApi.push({
                    project: projectName,
                    employeeEmail: currentUser.email,
                    due: deadline,
                    deadline: deadline,
                    notes: a.duties || '',
                    projectId: String(p._id || p.id || '')
                });
            });
        });

        var stored = getStored('assignments', []);
        var storedMine = stored.filter(function (a) {
            return a.employeeEmail && String(a.employeeEmail).toLowerCase() === emailLc;
        });
        var others = stored.filter(function (a) {
            return !(a.employeeEmail && String(a.employeeEmail).toLowerCase() === emailLc);
        });
        // Merge API + portal/bootstrap rows (do not wipe PortalState-only assigns)
        var seen = {};
        var mine = [];
        function pushRow(a) {
            var k = String(a.projectId || a.project || '').toLowerCase();
            if (!k || seen[k]) return;
            seen[k] = true;
            mine.push(a);
        }
        fromApi.forEach(pushRow);
        storedMine.forEach(pushRow);
        // Also merge tasks assigned via Task Management
        (getStored('adminTasks', []) || getStored('employeeTasks', []) || []).forEach(function (t) {
            var assigneeEmail = String(t.assigneeEmail || t.employeeEmail || '').toLowerCase();
            var assigneeId = String(t.assignee || t.assigneeId || '');
            if (assigneeEmail !== emailLc && !(uid && assigneeId === uid)) return;
            var projectLabel = t.projectName || t.project || '';
            if (!projectLabel) return;
            pushRow({
                project: projectLabel,
                employeeEmail: currentUser.email,
                due: t.dueDate || '',
                deadline: t.dueDate || '',
                notes: t.title || t.description || '',
                projectId: String(t.projectId || t.project || '')
            });
        });
        setStored('assignments', others.concat(mine));
        if (callback) callback(mine);
        return mine;
    }).catch(function () {
        var fallback = getStored('assignments', []).filter(function (a) {
            return a.employeeEmail && a.employeeEmail.toLowerCase() === currentUser.email.toLowerCase();
        });
        if (callback) callback(fallback);
        return fallback;
    });
}

window.setupEmployeeInteractions = function (currentUser) {
    var assignmentsBody = document.getElementById('employeeAssignmentsBody');
    syncEmployeeAssignmentsFromApi(currentUser, function (myAssignments) {
        if (assignmentsBody) renderAssignments(assignmentsBody, myAssignments, true);
    });

    var projectFilterTabs = document.querySelectorAll('#employeeProjectFilterTabs .filter-btn');
    projectFilterTabs.forEach(function (btn) {
        btn.addEventListener('click', function () {
            projectFilterTabs.forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
            window._employeeProjectFilter = btn.getAttribute('data-filter') || 'all';
            syncEmployeeAssignmentsFromApi(currentUser, function (mine) {
                renderEmployeeAssignmentsTable(assignmentsBody, mine);
            });
        });
    });

    var taskUpdateModal = document.getElementById('employeeTaskUpdateModal');
    var taskUpdateForm = document.getElementById('employeeTaskUpdateForm');
    document.querySelectorAll('[data-close="employeeTaskUpdateModal"]').forEach(function (el) {
        el.addEventListener('click', function () { document.getElementById('employeeTaskUpdateModal').classList.remove('open'); });
    });
    if (taskUpdateModal) taskUpdateModal.addEventListener('click', function (e) { if (e.target === taskUpdateModal) taskUpdateModal.classList.remove('open'); });
    if (taskUpdateForm) {
        taskUpdateForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var project = (document.getElementById('taskUpdateProjectName') && document.getElementById('taskUpdateProjectName').value) || '';
            var description = document.getElementById('taskUpdateDescription').value;
            var fileInput = document.getElementById('taskUpdateImages');
            var files = fileInput && fileInput.files ? Array.prototype.slice.call(fileInput.files) : [];
            
            // Validate image sizes before processing
            if (files.length > 0) {
                var totalSize = 0;
                var maxSize = 5 * 1024 * 1024; // 5MB per file
                var maxTotalSize = 15 * 1024 * 1024; // 15MB total
                
                for (var i = 0; i < files.length; i++) {
                    if (files[i].size > maxSize) {
                        alert('Image "' + files[i].name + '" is too large (max 5MB per image). Please compress the image and try again.');
                        return;
                    }
                    totalSize += files[i].size;
                }
                
                if (totalSize > maxTotalSize) {
                    alert('Total size of all images (' + (totalSize / 1024 / 1024).toFixed(2) + 'MB) exceeds the maximum allowed (15MB). Please use fewer or smaller images.');
                    return;
                }
                
                console.log('Image validation passed. Total size:', (totalSize / 1024 / 1024).toFixed(2), 'MB for', files.length, 'images');
            }
            var token = sessionStorage.getItem('authToken');
            
            // Validate that at least one image is provided
            if (!files || files.length === 0) {
                alert('Please upload at least one image for your project progress update.');
                return;
            }
            
            // Limit to maximum 8 images
            if (files.length > 8) {
                alert('You can upload a maximum of 8 images. Please select fewer images.');
                return;
            }
            function sendWithImages(imageArr) {
                fetch((window.API_BASE || '') + '/api/portal/employee-progress', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                    body: JSON.stringify({ project: project, description: description, images: imageArr || [] })
                }).then(function (r) {
                    if (!r.ok) return r.json().then(function (j) { throw new Error(j.error || 'failed'); });
                    return r.json();
                }).then(function () {
                    taskUpdateForm.reset();
                    if (taskUpdateModal) taskUpdateModal.classList.remove('open');
                    return fetch((window.API_BASE || '') + '/api/portal/bootstrap', { headers: { Authorization: 'Bearer ' + token } });
                }).then(function (r) {
                    if (r && r.ok) return r.json();
                }).then(function (data) {
                    if (data && data.employeeTaskUpdates) __portalCache.employeeTaskUpdates = data.employeeTaskUpdates;
                    refreshNotificationsBadge();
                    alert('Progress submitted.');
                }).catch(function () {
                    alert('Could not submit progress. Check assignment matches this project.');
                });
            }
            if (files.length) {
                Promise.all(files.map(function (file) {
                    return new Promise(function (resolve) {
                        var reader = new FileReader();
                        reader.onload = function () { resolve(reader.result); };
                        reader.readAsDataURL(file);
                    });
                })).then(sendWithImages);
            } else { sendWithImages([]); }
        });
    }

    var timeModal = document.getElementById('employeeTimeModal');
    var timeForm = document.getElementById('employeeTimeForm');
    var timeEntriesBody = document.querySelector('.time-entries tbody');
    var addTimeBtn = document.getElementById('employeeAddTimeBtn');
    if (addTimeBtn && timeModal) addTimeBtn.addEventListener('click', function () { timeModal.classList.add('open'); });
    document.querySelectorAll('[data-close="employeeTimeModal"]').forEach(function (el) {
        el.addEventListener('click', function () { document.getElementById('employeeTimeModal').classList.remove('open'); });
    });
    if (timeModal) timeModal.addEventListener('click', function (e) { if (e.target === timeModal) timeModal.classList.remove('open'); });
    if (timeForm && timeEntriesBody) {
        timeForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var entries = getStored('employeeTimeEntries', []);
            entries.push({
                date: document.getElementById('timeEntryDate').value,
                project: document.getElementById('timeEntryProject').value,
                description: document.getElementById('timeEntryDescription').value,
                hours: parseFloat(document.getElementById('timeEntryHours').value),
                employeeEmail: currentUser ? currentUser.email : 'employee@demo.com'
            });
            setStored('employeeTimeEntries', entries);
            renderEmployeeTimeEntries(timeEntriesBody, entries);
            timeForm.reset();
            timeModal.classList.remove('open');
        });
    }

    var timeEditModal = document.getElementById('employeeTimeEditModal');
    var timeEditForm = document.getElementById('employeeTimeEditForm');
    if (timeEditModal) {
        document.querySelectorAll('[data-close="employeeTimeEditModal"]').forEach(function (el) {
            el.addEventListener('click', function () { timeEditModal.classList.remove('open'); });
        });
        timeEditModal.addEventListener('click', function (e) { if (e.target === timeEditModal) timeEditModal.classList.remove('open'); });
    }
    if (timeEditForm && timeEntriesBody) {
        timeEditForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var idx = parseInt(document.getElementById('timeEditIndex').value, 10);
            var entries = getStored('employeeTimeEntries', []);
            if (isNaN(idx) || idx < 0 || idx >= entries.length) { timeEditModal.classList.remove('open'); return; }
            entries[idx] = {
                date: document.getElementById('timeEditDate').value,
                project: document.getElementById('timeEditProject').value,
                description: document.getElementById('timeEditDescription').value,
                hours: parseFloat(document.getElementById('timeEditHours').value) || 0,
                employeeEmail: entries[idx].employeeEmail
            };
            setStored('employeeTimeEntries', entries);
            renderEmployeeTimeEntries(timeEntriesBody, entries);
            timeEditForm.reset();
            if (timeEditModal) timeEditModal.classList.remove('open');
        });
    }
};

function renderEmployeeTimeEntries(tbody, entries) {
    if (!tbody) return;
    var list = entries && entries.length ? entries : [];
    tbody.innerHTML = list.map(function (entry, index) {
        return '<tr>' +
            '<td>' + escapeHtml(entry.date) + '</td>' +
            '<td>' + escapeHtml(entry.project) + '</td>' +
            '<td>' + escapeHtml(entry.description) + '</td>' +
            '<td>' + entry.hours + '</td>' +
            '<td><button class="btn-icon" onclick="editTimeEntry(' + index + ')"><i class="fas fa-edit"></i></button></td>' +
            '</tr>';
    }).join('');
    var remEl = document.getElementById('employeeTimeRemaining');
    if (remEl) {
        var now = new Date();
        var mon = new Date(now);
        mon.setDate(now.getDate() - now.getDay() + (now.getDay() === 0 ? -6 : 1));
        var weekStart = mon.toISOString().slice(0, 10);
        var weekEnd = new Date(mon);
        weekEnd.setDate(mon.getDate() + 6);
        var weekEndStr = weekEnd.toISOString().slice(0, 10);
        var weekHours = list.filter(function (e) { return e.date >= weekStart && e.date <= weekEndStr; }).reduce(function (sum, e) { return sum + (parseFloat(e.hours) || 0); }, 0);
        var remaining = Math.max(0, 40 - weekHours);
        remEl.innerHTML = '<p><strong>This week:</strong> ' + weekHours.toFixed(1) + ' hours logged &middot; <strong>' + remaining.toFixed(1) + ' hours remaining</strong> (out of 40h)</p>';
        remEl.className = 'time-remaining-bar';
    }
}

function renderEmployeeOngoingForUpdate() {
    var container = document.getElementById('employeeOngoingProgressList');
    if (!container) return;
    var cu = JSON.parse(sessionStorage.getItem('currentUser') || '{}');
    var assignments = getStored('assignments', []).filter(function (a) {
        return a.employeeEmail && cu && a.employeeEmail.toLowerCase() === (cu.email || '').toLowerCase();
    });
    var statusMap = getEmployeeAssignmentStatus();
    var ongoing = assignments.filter(function (a) {
        var key = (a.project || '') + '|' + (a.employeeEmail || '');
        return (statusMap[key] || 'not-started') !== 'completed';
    });
    container.innerHTML = ongoing.length ? ongoing.map(function (a) {
        var key = (a.project || '') + '|' + (a.employeeEmail || '');
        var st = statusMap[key] || 'not-started';
        var projEsc = escapeAttr(a.project || '');
        var dl = a.deadline || a.due || '-';
        return '<div class="deadline-item" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">' +
            '<div><strong>' + escapeHtml(a.project || '') + '</strong>' +
            '<p style="margin:4px 0 0;">Deadline: ' + escapeHtml(dl) + ' \xb7 Status: ' + escapeHtml(st) + '</p></div>' +
            '<button type="button" class="btn btn-primary btn-sm" onclick="openEmployeeProgressModal(\'' + projEsc + '\')">Update progress</button></div>';
    }).join('') : '<p class="empty-state">No ongoing projects need updates.</p>';
}

function loadEmployeeDashboard() {
    var timeEntries = getStored('employeeTimeEntries', null);
    renderEmployeeTimeEntries(document.querySelector('.time-entries tbody'), timeEntries || []);
    var cu = JSON.parse(sessionStorage.getItem('currentUser') || '{}');
    var myAssignments = getStored('assignments', []).filter(function (a) {
        return a.employeeEmail && cu && a.employeeEmail.toLowerCase() === (cu.email || '').toLowerCase();
    });
    syncEmployeeAssignmentsFromApi(cu, function (synced) {
        refreshEmployeeDashboardStats(synced, cu);
    });
}

function refreshEmployeeDashboardStats(myAssignments, cu) {
    myAssignments = myAssignments || [];
    var statusMap = getEmployeeAssignmentStatus();
    var activeCount = myAssignments.filter(function (a) { return (statusMap[(a.project || '') + '|' + (a.employeeEmail || '')] || 'not-started') === 'active'; }).length;
    var completedCount = myAssignments.filter(function (a) { return (statusMap[(a.project || '') + '|' + (a.employeeEmail || '')] || 'not-started') === 'completed'; }).length;
    var now = new Date();
    var mon = new Date(now);
    mon.setDate(now.getDate() - now.getDay() + (now.getDay() === 0 ? -6 : 1));
    var weekStart = mon.toISOString().slice(0, 10);
    var weekEnd = new Date(mon); weekEnd.setDate(mon.getDate() + 6);
    var weekEndStr = weekEnd.toISOString().slice(0, 10);
    var entries = getStored('employeeTimeEntries', []);
    var weekHours = entries.filter(function (e) { return e.date >= weekStart && e.date <= weekEndStr; }).reduce(function (sum, e) { return sum + (parseFloat(e.hours) || 0); }, 0);
    var statActive = document.getElementById('employeeStatActive');
    var statHours = document.getElementById('employeeStatHours');
    var statAssigned = document.getElementById('employeeStatAssigned');
    var statDone = document.getElementById('employeeStatCompleted');
    if (statActive) statActive.textContent = String(activeCount);
    if (statHours) statHours.textContent = weekHours.toFixed(1);
    if (statAssigned) statAssigned.textContent = String(myAssignments.length);
    if (statDone) statDone.textContent = String(completedCount);
    var deadlinesList = document.getElementById('employeeScheduleDeadlines');
    if (deadlinesList) {
        deadlinesList.innerHTML = myAssignments.length ? myAssignments.slice(0, 10).map(function (a) {
            return '<div class="deadline-item"><i class="fas fa-calendar-alt" style="color:var(--primary);"></i><div><strong>' + escapeHtml(a.project || '') + '</strong><p>Due: ' + escapeHtml(a.deadline || a.due || '-') + '</p></div></div>';
        }).join('') : '<div class="deadline-item"><i class="fas fa-calendar-alt"></i><div><strong>No upcoming deadlines</strong><p>Assignments from admin will appear here.</p></div></div>';
    }
    var timesheetBody = document.getElementById('employeeTimesheetBody');
    if (timesheetBody) {
        var weekEntries = entries.filter(function (e) { return e.date >= weekStart && e.date <= weekEndStr; });
        timesheetBody.innerHTML = weekEntries.length ? weekEntries.map(function (e) {
            return '<tr><td>' + escapeHtml(e.date || '') + '</td><td>' + escapeHtml(e.project || '') + '</td><td>' + escapeHtml(e.description || '') + '</td><td>' + (e.hours || '') + '</td></tr>';
        }).join('') : '<tr><td colspan="4">No entries this week. Add time from Time Tracking.</td></tr>';
    }
    var assignmentsBody = document.getElementById('employeeAssignmentsBody');
    if (assignmentsBody && cu) {
        renderEmployeeAssignmentsTable(assignmentsBody, myAssignments);
    }
    renderEmployeeOngoingForUpdate();
}

// ===== CLIENT PORTAL =====

function clientPortalProjectGroup(p) {
    var s = (p.status || '').toLowerCase();
    if (s.indexOf('complete') !== -1) return 'completed';
    if (s === 'pending' || s === 'review') return 'pending';
    return 'ongoing';
}

window.applyClientProjectFilter = function () {
    var projectsContainer = document.getElementById('clientProjectsGrid');
    if (!projectsContainer) return;
    var f = window._clientProjectFilter || 'all';
    var list = window._clientProjectsList || [];
    var filtered = f === 'all' ? list : list.filter(function (p) { return clientPortalProjectGroup(p) === f; });
    var adminUpdates = getStored('adminClientProgressUpdates', []);
    if (!filtered.length) { projectsContainer.innerHTML = '<p class="empty-state">No projects in this view.</p>'; return; }
    projectsContainer.innerHTML = filtered.map(function (project) {
        var stClass = String(project.status || 'active').toLowerCase().replace(/\s+/g, '-');
        var deadline = project.deadline || project.completionDate || '-';
        var ups = adminUpdates.filter(function (u) {
            return String(u.projectId) === String(project._id || project.id) || (u.projectName && u.projectName === project.name);
        });
        var upHtml = ups.length ? '<div class="client-admin-updates"><strong>Updates from your team</strong>' +
            ups.slice().reverse().slice(0, 3).map(function (u) {
                return '<p class="small-meta">' + (u.createdAt || u.at || u.date ? new Date(u.createdAt || u.at || u.date).toLocaleString() : '') + ': ' + escapeHtml((u.message || '').slice(0, 160)) + '</p>';
            }).join('') + '</div>' : '';
        var pid = escapeAttr(String(project._id || project.id));
        var pname = escapeAttr(project.name || '');
        var budget = parseFloat(project.budget) || 0;
        var paid = parseFloat(project.moneyPaid) || 0;
        var used = parseFloat(project.moneyUsed) || 0;
        var remaining = parseFloat(project.moneyRemaining) || 0;
        var owed = parseFloat(project.moneyOwed) || 0;
        function fmtMoney(n) {
            if (n >= 1000000000) return 'KES ' + (n / 1000000000).toFixed(2) + 'B';
            if (n >= 1000000) return 'KES ' + (n / 1000000).toFixed(2) + 'M';
            if (n >= 1000) return 'KES ' + (n / 1000).toFixed(1) + 'K';
            return 'KES ' + n.toLocaleString();
        }
        var financeHtml = budget > 0 ? '<div class="project-finances">' +
            '<p><strong>Budget:</strong> ' + fmtMoney(budget) + '</p>' +
            '<p><strong>Paid:</strong> ' + fmtMoney(paid) + '</p>' +
            '<p><strong>Used:</strong> ' + fmtMoney(used) + '</p>' +
            '<p><strong>Remaining:</strong> ' + fmtMoney(remaining) + '</p>' +
            (owed > 0 ? '<p><strong>Owed:</strong> ' + fmtMoney(owed) + '</p>' : '') +
            '</div>' : '';
        var locLabel = formatProjectLocation(project.location);
        var projectImg = (project.images && project.images[0]) || project.image || '/images/project1.jpg';
        var optimizedProjectImg = typeof ImageOptimizer !== 'undefined' && ImageOptimizer.optimizeImageUrl ? ImageOptimizer.optimizeImageUrl(projectImg, 'PORTFOLIO_CARD') : projectImg;
        return '<article class="project-card client-project-card">' +
            '<div class="project-image client-project-image"><img src="' + escapeHtml(optimizedProjectImg) + '" alt="' + escapeHtml(project.name) + '" width="800" height="600" loading="lazy" onerror="this.src=\'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgZmlsbD0iI2Y3ZjdmNyIvPjwvc3ZnPg==\'"></div>' +
            '<div class="project-details client-project-details">' +
            '<h3>' + escapeHtml(project.name) + '</h3>' +
            '<p>Status: <span class="status-badge status-' + stClass + '">' + escapeHtml(project.status || '') + '</span></p>' +
            (locLabel ? '<p><strong>Location:</strong> ' + escapeHtml(locLabel) + '</p>' : '') +
            '<p><strong>Deadline:</strong> ' + escapeHtml(deadline) + '</p>' +
            financeHtml +
            '<div class="progress-bar"><div class="progress-fill" style="width:' + (project.progress || 0) + '%"></div></div>' +
            '<p>Progress: ' + (project.progress || 0) + '%</p>' +
            '<p><strong>Next Milestone:</strong> ' + escapeHtml(project.nextMilestone || '-') + '</p>' +
            upHtml +
            '<div class="project-actions">' +
            '<button type="button" class="btn btn-primary" onclick="viewProjectDetails(\'' + pid + '\')">View Details</button> ' +
            '<button type="button" class="btn btn-secondary" onclick="openProjectInquiryModal(\'' + pid + '\',\'' + pname + '\')">Inquire</button>' +
            '</div></div></article>';
    }).join('');
};

function updateMoneyOverview(projects) {
    var totalPaid = 0, totalUsed = 0, totalBudget = 0, totalOwed = 0;
    projects.forEach(function (project) {
        totalPaid += parseFloat(project.moneyPaid) || 0;
        totalUsed += parseFloat(project.moneyUsed) || 0;
        totalBudget += parseFloat(project.budget) || 0;
        totalOwed += parseFloat(project.moneyOwed) || 0;
    });
    var totalLeft = totalBudget - totalUsed;
    function fmtMoney(n) {
        if (n >= 1000000000) return 'KES ' + (n / 1000000000).toFixed(2) + 'B';
        if (n >= 1000000) return 'KES ' + (n / 1000000).toFixed(2) + 'M';
        if (n >= 1000) return 'KES ' + (n / 1000).toFixed(1) + 'K';
        return 'KES ' + n.toLocaleString();
    }
    var tpEl = document.getElementById('totalPaid');
    var muEl = document.getElementById('moneyUsed');
    var mlEl = document.getElementById('moneyLeft');
    var tbEl = document.getElementById('totalBudget');
    var moEl = document.getElementById('moneyOwed');
    if (tpEl) tpEl.textContent = fmtMoney(totalPaid);
    if (muEl) muEl.textContent = fmtMoney(totalUsed);
    if (mlEl) mlEl.textContent = fmtMoney(totalLeft);
    if (tbEl) tbEl.textContent = fmtMoney(totalBudget);
    if (moEl) moEl.textContent = fmtMoney(totalOwed);
    
    console.log('Client money overview updated:', {
        totalPaid: totalPaid,
        totalUsed: totalUsed,
        totalBudget: totalBudget,
        totalLeft: totalLeft,
        totalOwed: totalOwed,
        projectCount: projects.length
    });
}

function renderClientTimeline(projects) {
    var list = document.getElementById('clientTimelineList');
    if (!list) return;
    var items = [];
    (projects || []).forEach(function (p) {
        items.push({
            date: p.endDate || p.deadline || p.updatedAt || new Date().toISOString(),
            title: p.name || 'Project',
            detail: 'Status: ' + (p.status || 'Active') + ' · Progress: ' + (p.progress || 0) + '%'
        });
    });
    (getStored('adminClientProgressUpdates', []) || []).forEach(function (u) {
        items.push({
            date: u.createdAt || u.date || new Date().toISOString(),
            title: 'Update · ' + (u.projectName || 'Project'),
            detail: u.message || u.text || 'Progress update'
        });
    });
    (getStored('employeeTaskUpdates', []) || []).forEach(function (u) {
        items.push({
            date: u.createdAt || u.date || new Date().toISOString(),
            title: 'Employee update · ' + (u.project || u.projectName || 'Project'),
            detail: u.description || u.message || 'Progress submitted'
        });
    });
    items.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    if (!items.length) {
        list.innerHTML = '<p class="empty-state">No timeline events yet.</p>';
        return;
    }
    list.innerHTML = items.slice(0, 40).map(function (it) {
        return '<div class="timeline-item"><strong>' + escapeHtml(it.title) + '</strong>' +
            '<div class="timeline-date">' + escapeHtml(new Date(it.date).toLocaleString()) + '</div>' +
            '<p>' + escapeHtml(it.detail) + '</p></div>';
    }).join('');
}

function loadClientDashboard() {
    var currentUser = JSON.parse(sessionStorage.getItem('currentUser') || 'null');
    var authToken = sessionStorage.getItem('authToken');

    function updateClientStats() {
        var projects = window._clientProjectsList || [];
        var pendingInv = (getStored('clientInvoices', []) || []).filter(function (i) {
            return (i.status || '').toLowerCase().indexOf('pending') !== -1 || (i.status || '').toLowerCase() === 'due';
        }).length;
        var docCount = (getStored('clientDocuments', []) || []).length;
        var activeProjects = projects.filter(function (p) { return clientPortalProjectGroup(p) === 'ongoing'; }).length;
        // Count actual milestones from projects, not just ongoing projects
        var milestones = 0;
        projects.forEach(function(p) {
            if (p.milestones && Array.isArray(p.milestones)) {
                milestones += p.milestones.filter(function(m) {
                    return m.status !== 'completed';
                }).length;
            }
        });
        var elP = document.getElementById('clientStatProjects');
        var elD = document.getElementById('clientStatDocs');
        var elI = document.getElementById('clientStatInvoices');
        var elM = document.getElementById('clientStatMilestones');
        if (elP) elP.textContent = String(activeProjects);
        if (elD) elD.textContent = String(docCount);
        if (elI) elI.textContent = String(pendingInv);
        if (elM) elM.textContent = String(milestones);
        updateMoneyOverview(projects);
    }

    if (authToken && currentUser) {
        // Load client's own projects
        fetch(window.API_BASE + '/api/projects?client=true', {
            headers: { 'Authorization': 'Bearer ' + authToken }
        }).then(function (r) {
            if (!r.ok) throw new Error('Failed');
            return r.json();
        }).then(function (projects) {
            console.log('Client projects received:', projects);
            console.log('Number of projects:', projects.length);
            // Projects are already filtered by client user ID from backend
            window._clientProjectsList = projects.map(function (p) {
                return {
                    _id: p._id || p.id,
                    id: p._id || p.id,
                    name: p.name,
                    image: (p.images && p.images[0]) || p.image || '/images/project1.jpg',
                    images: p.images || [],
                    progress: p.progress || 0,
                    status: p.status || 'Active',
                    nextMilestone: p.nextMilestone || '-',
                    completionDate: p.completionDate || '-',
                    deadline: p.endDate || p.completionDate || '',
                    endDate: p.endDate,
                    description: p.description || '',
                    location: p.location,
                    category: p.category || 'Commercial',
                    client: p.client,
                    foremanName: p.foremanName,
                    assignedForeman: p.assignedForeman,
                    moneyPaid: p.moneyPaid || 0,
                    moneyUsed: p.moneyUsed || 0,
                    moneyRemaining: p.moneyRemaining || 0,
                    moneyOwed: p.moneyOwed || 0,
                    budget: p.budget || 0,
                    updatedAt: p.updatedAt
                };
            });
            renderClientTimeline(window._clientProjectsList);
            window._clientProjectFilter = window._clientProjectFilter || 'all';
            window.applyClientProjectFilter();
            updateClientStats();
        }).catch(function () {
            window._clientProjectsList = [];
            window._clientProjectFilter = window._clientProjectFilter || 'all';
            window.applyClientProjectFilter();
            updateClientStats();
        });
    } else {
        window._clientProjectsList = [];
        window._clientProjectFilter = window._clientProjectFilter || 'all';
        window.applyClientProjectFilter();
        updateClientStats();
    }

    var clientProjTabs = document.querySelectorAll('#clientProjectFilterTabs .filter-btn');
    if (clientProjTabs.length && !window._clientProjectsFilterBound) {
        window._clientProjectsFilterBound = true;
        clientProjTabs.forEach(function (btn) {
            btn.addEventListener('click', function () {
                clientProjTabs.forEach(function (b) { b.classList.remove('active'); });
                btn.classList.add('active');
                window._clientProjectFilter = btn.getAttribute('data-filter') || 'all';
                window.applyClientProjectFilter();
            });
        });
    }

    function loadClientDocuments() {
        if (!authToken || !currentUser) { renderClientDocuments([]); return; }
        fetch(window.API_BASE + '/api/documents?client=true', {
            headers: { 'Authorization': 'Bearer ' + authToken }
        }).then(function (r) {
            if (!r.ok) throw new Error('Failed');
            return r.json();
        }).then(function (docs) {
            setStored('clientDocuments', docs || []);
            renderClientDocuments(docs || []);
            updateClientStats();
        }).catch(function () { renderClientDocuments([]); });
    }

    function renderClientDocuments(docs) {
        var documentsList = document.getElementById('clientDocumentsBody');
        if (!documentsList) return;
        if (!docs || !docs.length) {
            documentsList.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:20px;">No documents available</td></tr>';
        } else {
            documentsList.innerHTML = docs.map(function (doc) {
                return '<tr>' +
                    '<td>' + escapeHtml(doc.name) + '</td>' +
                    '<td>' + new Date(doc.createdAt).toLocaleDateString() + '</td>' +
                    '<td>' + escapeHtml(doc.size || '-') + '</td>' +
                    '<td><button class="btn btn-sm btn-primary" onclick="downloadDocument(\'' + escapeAttr(doc._id || doc.id) + '\')">Download</button></td>' +
                    '</tr>';
            }).join('');
        }
    }

    loadClientDocuments();

    var uploadDocBtn = document.getElementById('clientUploadDocBtn');
    var uploadDocModal = document.getElementById('clientUploadDocModal');
    var uploadDocForm = document.getElementById('clientUploadDocForm');
    if (uploadDocBtn && uploadDocModal) uploadDocBtn.addEventListener('click', function () { uploadDocModal.classList.add('open'); });
    document.querySelectorAll('[data-close="clientUploadDocModal"]').forEach(function (el) {
        el.addEventListener('click', function () { document.getElementById('clientUploadDocModal').classList.remove('open'); });
    });
    if (uploadDocModal) uploadDocModal.addEventListener('click', function (e) { if (e.target === uploadDocModal) uploadDocModal.classList.remove('open'); });
    if (uploadDocForm) {
        uploadDocForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var name = document.getElementById('clientDocName').value.trim() || 'Document';
            var fileInput = document.getElementById('clientDocFile');
            var file = fileInput && fileInput.files[0];
            function postDoc(fileData, fileMeta) {
                var token = sessionStorage.getItem('authToken');
                return fetch((window.API_BASE || '') + '/api/documents', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: 'Bearer ' + token
                    },
                    body: JSON.stringify({
                        title: name,
                        name: name,
                        fileName: fileMeta.fileName,
                        fileData: fileData,
                        fileSize: fileMeta.fileSize,
                        mimeType: fileMeta.mimeType,
                        clientEmail: currentUser.email
                    })
                }).then(function (r) {
                    if (!r.ok) return r.json().then(function (d) { throw new Error(d.error || 'Failed'); });
                    return r.json();
                }).then(function () {
                    loadClientDocuments();
                    uploadDocForm.reset();
                    uploadDocModal.classList.remove('open');
                }).catch(function (err) {
                    alert(err.message || 'Failed to upload document');
                });
            }
            if (file) {
                var reader = new FileReader();
                reader.onload = function () {
                    postDoc(reader.result, {
                        fileName: file.name,
                        fileSize: file.size,
                        mimeType: file.type || 'application/octet-stream'
                    });
                };
                reader.readAsDataURL(file);
            } else {
                alert('Please choose a file to upload.');
            }
        });
    }

    function loadClientInvoices() {
        if (!authToken || !currentUser) { renderClientInvoices([]); return; }
        fetch(window.API_BASE + '/api/invoices?client=true', {
            headers: { 'Authorization': 'Bearer ' + authToken }
        }).then(function (r) {
            if (!r.ok) throw new Error('Failed');
            return r.json();
        }).then(function (invoices) {
            setStored('clientInvoices', invoices || []);
            renderClientInvoices(invoices || []);
            updateClientStats();
        }).catch(function () { renderClientInvoices([]); });
    }

    function renderClientInvoices(invoices) {
        var invoicesList = document.getElementById('clientInvoicesBody');
        if (!invoicesList) return;
        if (!invoices || !invoices.length) {
            invoicesList.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;">No invoices available</td></tr>';
        } else {
            invoicesList.innerHTML = invoices.map(function (invoice) {
                var number = invoice.number || invoice.invoiceNumber || '';
                var iid = escapeAttr(String(number || invoice._id || invoice.id));
                return '<tr>' +
                    '<td>' + escapeHtml(number) + '</td>' +
                    '<td>' + escapeHtml(String(invoice.amount != null ? invoice.amount : '')) + '</td>' +
                    '<td>' + (invoice.createdAt || invoice.dueDate ? new Date(invoice.createdAt || invoice.dueDate).toLocaleDateString() : '-') + '</td>' +
                    '<td><span class="status-badge status-' + escapeHtml((invoice.status || '').toLowerCase()) + '">' + escapeHtml(invoice.status || '') + '</span></td>' +
                    '<td>' +
                    '<button class="btn-icon" onclick="viewInvoice(\'' + iid + '\')" title="View"><i class="fas fa-eye"></i></button> ' +
                    '<button class="btn-icon" onclick="downloadClientInvoice(\'' + iid + '\')" title="Download"><i class="fas fa-download"></i></button>' +
                    '</td></tr>';
            }).join('');
        }
    }

    var inquiryModal = document.getElementById('clientProjectInquiryModal');
    var inquiryForm = document.getElementById('clientProjectInquiryForm');
    if (inquiryForm) {
        inquiryForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var cu = JSON.parse(sessionStorage.getItem('currentUser') || 'null');
            if (!cu) { alert('Please log in to send inquiries.'); return; }
            var inquiryData = {
                projectId: document.getElementById('inquiryProjectId').value,
                projectName: document.getElementById('inquiryProjectName').value,
                clientEmail: cu.email, clientName: cu.name,
                subject: document.getElementById('inquirySubject').value,
                message: document.getElementById('inquiryMessage').value,
                priority: document.getElementById('inquiryPriority').value,
                createdAt: new Date().toISOString(), status: 'pending'
            };
            fetch(window.API_BASE + '/api/inquiries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + sessionStorage.getItem('authToken') },
                body: JSON.stringify(inquiryData)
            }).then(function (r) {
                if (!r.ok) throw new Error('Failed');
                return r.json();
            }).then(function () {
                alert('Your inquiry has been sent successfully! We will respond within 24 hours.');
                inquiryForm.reset();
                if (inquiryModal) inquiryModal.classList.remove('open');
            }).catch(function () { alert('Failed to send inquiry. Please try again.'); });
        });
    }

    loadClientInquiries();
    loadClientInvoices();

    var messagesList = document.getElementById('clientMessagesList');
    if (messagesList) {
        var msgs = getStored('portalMessages', []).filter(function (m) { return m.to === (currentUser && currentUser.email); });
        messagesList.innerHTML = msgs.length ? msgs.slice().reverse().map(function (m) {
            return '<div class="message-card">' +
                '<div class="message-from">From: ' + escapeHtml(m.from) + '</div>' +
                '<div class="message-meta">' + (m.project ? 'Project: ' + escapeHtml(m.project) + ' \xb7 ' : '') + (m.timestamp ? new Date(m.timestamp).toLocaleString() : '') + '</div>' +
                '<div class="message-body">' + escapeHtml(m.body) + '</div>' +
                '</div>';
        }).join('') : '<p class="empty-state">No messages yet.</p>';
    }

    var supportName = document.getElementById('supportName');
    var supportEmail = document.getElementById('supportEmail');
    if (currentUser && supportName) supportName.value = currentUser.name || '';
    if (currentUser && supportEmail) supportEmail.value = currentUser.email || '';
}

function loadClientInquiries() {
    var authToken = sessionStorage.getItem('authToken');
    var currentUser = JSON.parse(sessionStorage.getItem('currentUser') || 'null');
    if (!authToken || !currentUser) return;
    fetch(window.API_BASE + '/api/inquiries?client=' + encodeURIComponent(currentUser.email), {
        headers: { 'Authorization': 'Bearer ' + authToken }
    }).then(function (r) { return r.json(); }).then(function (inquiries) {
        var inquiriesList = document.getElementById('clientInquiriesList');
        if (!inquiriesList) return;
        inquiriesList.innerHTML = inquiries.length ? inquiries.map(function (inquiry) {
            return '<div class="inquiry-item">' +
                '<div class="inquiry-header"><strong>' + escapeHtml(inquiry.subject) + '</strong><span class="status-badge status-' + escapeHtml(inquiry.status) + '">' + escapeHtml(inquiry.status) + '</span></div>' +
                '<div class="inquiry-body">' + escapeHtml(inquiry.message) + '</div>' +
                '<div class="inquiry-footer"><small>Submitted: ' + new Date(inquiry.createdAt).toLocaleDateString() + '</small>' +
                (inquiry.response ? '<div class="inquiry-response"><strong>Response:</strong> ' + escapeHtml(inquiry.response) + '</div>' : '') +
                '</div></div>';
        }).join('') : '<p class="empty-state">No inquiries yet.</p>';
    }).catch(function (error) { console.error('Error loading inquiries:', error); });
}

// ===== ADMIN DASHBOARD =====

async function renderPendingApprovals() {
    var tbody = document.getElementById('adminPendingApprovalsBody');
    if (!tbody) return;
    var token = sessionStorage.getItem('authToken');
    try {
        var r = await fetch((window.API_BASE || '') + '/api/admin/pending-users', { headers: { Authorization: 'Bearer ' + token } });
        if (!r.ok) { tbody.innerHTML = '<tr><td colspan="5">Could not load pending accounts.</td></tr>'; return; }
        var list = await r.json();
        tbody.innerHTML = list.length ? list.map(function (u) {
            return '<tr>' +
                '<td>' + escapeHtml(u.name || '') + '</td>' +
                '<td>' + escapeHtml(u.email || '') + '</td>' +
                '<td>' + escapeHtml(u.role || '') + '</td>' +
                '<td>' + (u.createdAt ? new Date(u.createdAt).toLocaleString() : '') + '</td>' +
                '<td><button type="button" class="btn btn-primary" data-approve-id="' + escapeHtml(u.id) + '">Approve</button></td>' +
                '</tr>';
        }).join('') : '<tr><td colspan="5">No pending accounts.</td></tr>';
        tbody.querySelectorAll('[data-approve-id]').forEach(function (btn) {
            btn.addEventListener('click', async function () {
                var id = btn.getAttribute('data-approve-id');
                var r2 = await fetch((window.API_BASE || '') + '/api/admin/users/' + id + '/approve', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
                if (r2.ok) {
                    await renderPendingApprovals();
                    refreshNotificationsBadge();
                    try {
                        var ur = await fetch((window.API_BASE || '') + '/api/admin/users', { headers: { Authorization: 'Bearer ' + token } });
                        if (ur.ok) {
                            __portalCache.portalUsers = await ur.json();
                            renderAdminUsers(document.querySelector('.users-list tbody'), __portalCache.portalUsers);
                            var tu = document.getElementById('totalUsers');
                            if (tu) tu.textContent = String(__portalCache.portalUsers.length);
                        }
                    } catch (e2) {}
                    alert('Account approved.');
                } else { alert('Could not approve.'); }
            });
        });
    } catch (e) {
        console.error(e);
        tbody.innerHTML = '<tr><td colspan="5">Error loading list.</td></tr>';
    }
}

async function renderAdminEnquiries() {
    var tbody = document.getElementById('adminEnquiriesBody');
    if (!tbody) return;
    var list = [];
    try {
        var r = await fetch((window.API_BASE || '') + '/api/admin/enquiries', { headers: { Authorization: 'Bearer ' + sessionStorage.getItem('authToken') } });
        if (r.ok) list = await r.json();
    } catch (e) { list = []; }
    tbody.innerHTML = list.length ? list.slice().reverse().map(function (e) {
        var enquiryId = e.id || e._id;
        var enquiryIdStr = enquiryId ? String(enquiryId) : '';
        var sourceLabel = e.source === 'contact' ? 'Contact page' : 'Homepage';
        var messagePreview = e.message
            ? escapeHtml(e.message.length > 120 ? e.message.substring(0, 120) + '…' : e.message)
            : '—';
        var deleteBtn = enquiryIdStr
            ? '<button type="button" class="btn-icon btn-delete-enquiry" data-enquiry-id="' + escapeAttr(enquiryIdStr) + '" title="Delete enquiry"><i class="fas fa-trash"></i></button>'
            : '<span class="text-muted" title="Redeploy backend to enable delete">—</span>';
        return '<tr>' +
            '<td>' + escapeHtml(sourceLabel) + '</td>' +
            '<td>' + escapeHtml(e.name || '') + '</td>' +
            '<td>' + escapeHtml(e.contact || '') + '</td>' +
            '<td>' + escapeHtml(e.type || '') + '</td>' +
            '<td style="max-width:220px;white-space:normal;">' + messagePreview + '</td>' +
            '<td>' + escapeHtml(e.location || '') + '</td>' +
            '<td>' + escapeHtml(e.timeline || '-') + '</td>' +
            '<td>' + escapeHtml(e.budget || '-') + '</td>' +
            '<td>' + (e.date ? new Date(e.date).toLocaleDateString() : '') + '</td>' +
            '<td>' + deleteBtn + '</td>' +
            '</tr>';
    }).join('') : '<tr><td colspan="10">No enquiries yet.</td></tr>';

    if (!tbody.dataset.enquiryDeleteBound) {
        tbody.dataset.enquiryDeleteBound = '1';
        tbody.addEventListener('click', function (ev) {
            var btn = ev.target.closest('.btn-delete-enquiry');
            if (!btn) return;
            var id = btn.getAttribute('data-enquiry-id');
            if (id) deleteProjectEnquiry(id);
        });
    }
}

window.deleteProjectEnquiry = async function (id) {
    if (!id || id === 'undefined' || id === 'null') {
        alert('Cannot delete: enquiry id is missing. Please redeploy the backend and refresh this page.');
        return;
    }
    if (!confirm('Delete this project enquiry? This cannot be undone.')) return;
    var token = sessionStorage.getItem('authToken');
    try {
        var r = await fetch((window.API_BASE || '') + '/api/admin/enquiries/' + encodeURIComponent(id), {
            method: 'DELETE',
            headers: { Authorization: 'Bearer ' + token }
        });
        if (!r.ok) {
            var data = {};
            try { data = await r.json(); } catch (e) {}
            throw new Error(data.error || 'Failed to delete enquiry');
        }
        await renderAdminEnquiries();
    } catch (e) {
        alert(e.message || 'Could not delete enquiry.');
    }
};

var webProjectImageEditState = { designed: [], built: [] };
var webProjectGalleryEditState = [];

function resetWebProjectImageEditState(designed, built) {
    webProjectImageEditState.designed = (designed || []).filter(Boolean).slice();
    webProjectImageEditState.built = (built || []).filter(Boolean).slice();
}

function renderWebProjectShowcaseSections(sections) {
    var container = document.getElementById('webProjectShowcaseSections');
    if (!container) return;
    var items = Array.isArray(sections) ? sections : [];
    container.innerHTML = items.map(function (section, index) {
        var image = section.image || '';
        return '<article class="admin-showcase-item" data-showcase-item>' +
            '<div class="admin-showcase-item-heading"><strong>Section ' + (index + 1) + '</strong>' +
            '<button type="button" class="admin-project-image-remove" data-showcase-action="up" aria-label="Move section up"' + (index === 0 ? ' disabled' : '') + '>↑</button>' +
            '<button type="button" class="admin-project-image-remove" data-showcase-action="down" aria-label="Move section down"' + (index === items.length - 1 ? ' disabled' : '') + '>↓</button>' +
            '<button type="button" class="admin-project-image-remove" data-showcase-action="remove" aria-label="Remove section">&times;</button></div>' +
            '<label>Image URL<input type="url" data-showcase-url value="' + escapeAttr(image) + '" placeholder="Upload an image or paste an image URL"></label>' +
            '<label>Upload replacement image<input type="file" accept="image/*" data-showcase-file></label>' +
            (image ? '<img class="admin-showcase-image-preview" src="' + escapeAttr(image) + '" alt="Showcase image preview">' : '<div class="admin-showcase-image-preview admin-showcase-image-empty">Image preview</div>') +
            '<label>Explanation<textarea rows="3" data-showcase-explanation>' + escapeHtml(section.explanation || '') + '</textarea></label>' +
            '</article>';
    }).join('');
}

function renderWebProjectGalleryImages() {
    var container = document.getElementById('webProjectGalleryPreview');
    if (!container) return;
    container.innerHTML = webProjectGalleryEditState.map(function (url, index) {
        return '<div class="admin-project-image-item">' +
            '<img src="' + escapeAttr(url) + '" alt="Project gallery image ' + (index + 1) + '" width="400" height="300" loading="lazy">' +
            '<button type="button" class="admin-project-image-remove" data-gallery-action="up" data-index="' + index + '" aria-label="Move image up"' + (index === 0 ? ' disabled' : '') + '>↑</button>' +
            '<button type="button" class="admin-project-image-remove" data-gallery-action="down" data-index="' + index + '" aria-label="Move image down"' + (index === webProjectGalleryEditState.length - 1 ? ' disabled' : '') + '>↓</button>' +
            '<button type="button" class="admin-project-image-remove" data-gallery-action="remove" data-index="' + index + '" aria-label="Remove gallery image">&times;</button>' +
            '</div>';
    }).join('');
}

function renderWebProjectSavedImageGalleries() {
    var section = document.getElementById('webProjectSavedImagesSection');
    var designedEl = document.getElementById('webProjectSavedDesignedGallery');
    var builtEl = document.getElementById('webProjectSavedBuiltGallery');
    var hint = document.getElementById('webProjectExistingImagesHint');
    var designed = webProjectImageEditState.designed || [];
    var built = webProjectImageEditState.built || [];
    var hasAny = designed.length > 0 || built.length > 0;
    var editIdField = document.getElementById('webProjectEditId');
    var isEditing = editIdField && editIdField.value;

    if (section) section.style.display = (isEditing || hasAny) ? 'block' : 'none';

    function galleryHtml(images, category) {
        if (!images.length) {
            return '<p class="admin-project-image-gallery-empty">No images in this category yet.</p>';
        }
        return images.map(function (url, i) {
            var optimizedUrl = typeof ImageOptimizer !== 'undefined' && ImageOptimizer.optimizeImageUrl ? ImageOptimizer.optimizeImageUrl(url, 'THUMBNAIL') : url;
            return '<div class="admin-project-image-item">' +
                '<img src="' + escapeAttr(optimizedUrl) + '" alt="Saved image ' + (i + 1) + '" width="400" height="300" loading="lazy">' +
                '<button type="button" class="admin-project-image-remove" data-category="' + escapeAttr(category) + '" data-url="' + escapeAttr(url) + '" onclick="removeWebProjectSavedImage(this)" title="Remove image" aria-label="Remove image">&times;</button>' +
                '</div>';
        }).join('');
    }

    if (designedEl) designedEl.innerHTML = galleryHtml(designed, 'designed');
    if (builtEl) builtEl.innerHTML = galleryHtml(built, 'built');

    if (hint) {
        hint.textContent = hasAny
            ? designed.length + ' As Designed, ' + built.length + ' As Built saved. Upload below to add more, or remove with × (updates public site right away).'
            : (isEditing ? 'No images left — upload new ones or save to keep this project without gallery images.' : '');
    }
}

function saveWebProjectImageChanges(successMessage) {
    var editIdField = document.getElementById('webProjectEditId');
    if (!editIdField || !editIdField.value || typeof getWebsiteProjects !== 'function') {
        return Promise.resolve();
    }
    var list = getWebsiteProjects().slice();
    var index = list.findIndex(function (p) { return String(p.id) === String(editIdField.value); });
    if (index === -1) return Promise.resolve();

    var designed = (webProjectImageEditState.designed || []).slice();
    var built = (webProjectImageEditState.built || []).slice();
    list[index] = Object.assign({}, list[index], {
        asDesignedImages: designed,
        asBuiltImages: built,
        projectImages: designed.length ? designed : built,
        image: designed[0] || built[0] || ''
    });

    return persistWebsiteProjects(list, successMessage);
}

window.removeWebProjectSavedImage = function (btn) {
    if (!btn) return;
    var category = btn.getAttribute('data-category');
    var url = btn.getAttribute('data-url');
    if (!url || !category) return;

    var editIdField = document.getElementById('webProjectEditId');
    var isEditing = editIdField && editIdField.value;
    var msg = isEditing
        ? 'Remove this image from the project? It will be removed from the public website immediately.'
        : 'Remove this image from the project? It will be deleted when you save.';
    if (!confirm(msg)) return;

    if (category === 'built') {
        webProjectImageEditState.built = (webProjectImageEditState.built || []).filter(function (u) { return u !== url; });
    } else {
        webProjectImageEditState.designed = (webProjectImageEditState.designed || []).filter(function (u) { return u !== url; });
    }
    renderWebProjectSavedImageGalleries();

    if (isEditing) {
        saveWebProjectImageChanges('Image removed. Refresh the public website to see the update.');
    }
};

async function renderAdminWebsiteProjects() {
    var tbody = document.getElementById('adminWebsiteProjectsBody');
    if (!tbody) return;
    var list = [];
    try {
        // Always fetch fresh data from the API
        if (typeof loadWebsiteProjects === 'function') {
            list = await loadWebsiteProjects(true);
        } else {
            // Fallback to cache if loadWebsiteProjects is not available
            if (typeof getWebsiteProjects === 'function') {
                list = getWebsiteProjects();
            }
        }
    } catch (e) { list = []; }

    var featuredCount = list.filter(function (p) { return p.featuredOnHomepage; }).length;

    tbody.innerHTML = list.length ? list.map(function (p) {
        var previewImg = (p.asDesignedImages && p.asDesignedImages[0]) || (p.projectImages && p.projectImages[0]) || (p.asBuiltImages && p.asBuiltImages[0]) || (p.image || '');
        var isFeatured = !!p.featuredOnHomepage;
        var homeSlot = isFeatured ? ((p.homeSortOrder || 0) + 1) : null;
        var homepageCell = '<div class="homepage-project-controls">';
        if (isFeatured) {
            homepageCell += '<span class="homepage-pin-badge" title="Shown on homepage">#' + homeSlot + '</span> ';
            homepageCell += '<button type="button" class="btn-icon btn-icon-sm" onclick="moveWebsiteProjectHomepage(\'' + escapeAttr(String(p.id)) + '\', -1)" title="Move earlier on homepage"><i class="fas fa-arrow-up"></i></button> ';
            homepageCell += '<button type="button" class="btn-icon btn-icon-sm" onclick="moveWebsiteProjectHomepage(\'' + escapeAttr(String(p.id)) + '\', 1)" title="Move later on homepage"><i class="fas fa-arrow-down"></i></button> ';
            homepageCell += '<button type="button" class="btn btn-sm btn-secondary homepage-unpin-btn" onclick="toggleWebsiteProjectHomepage(\'' + escapeAttr(String(p.id)) + '\')" title="Remove from homepage">Remove</button>';
        } else {
            var pinDisabled = featuredCount >= 4 ? ' disabled title="Maximum 4 homepage projects — remove one first"' : ' title="Show on homepage"';
            homepageCell += '<button type="button" class="btn btn-sm btn-primary homepage-pin-btn"' + pinDisabled + ' onclick="toggleWebsiteProjectHomepage(\'' + escapeAttr(String(p.id)) + '\')"><i class="fas fa-home"></i> Show on homepage</button>';
        }
        homepageCell += '</div>';

        var optimizedPreviewImg = typeof ImageOptimizer !== 'undefined' && ImageOptimizer.optimizeImageUrl ? ImageOptimizer.optimizeImageUrl(previewImg, 'THUMBNAIL') : previewImg;
        return '<tr>' +
            '<td><img src="' + escapeHtml(optimizedPreviewImg) + '" alt="' + escapeHtml(p.title || '') + '" width="60" height="40" loading="lazy" style="width:60px;height:40px;object-fit:cover;border-radius:4px;"></td>' +
            '<td>' + escapeHtml(p.title || '') + '</td>' +
            '<td>' + (typeof buildProjectCategorySelect === 'function' ? buildProjectCategorySelect(p.id, p.category || '', true) : escapeHtml(p.category || '')) + '</td>' +
            '<td>' + homepageCell + '</td>' +
            '<td>' + escapeHtml((p.description || '').substring(0, 100) + (p.description && p.description.length > 100 ? '...' : '')) + '</td>' +
            '<td>' +
            '<button class="btn-icon" onclick="editWebsiteProject(\'' + escapeAttr(String(p.id)) + '\')" title="Edit project"><i class="fas fa-edit"></i></button> ' +
            '<button class="btn-icon" onclick="deleteWebsiteProject(\'' + escapeAttr(String(p.id)) + '\')" title="Delete project"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="6" style="text-align:center;padding:40px;">No website projects yet. Click "Add Website Project" to get started.</td></tr>';
}

function normalizeHomepageOrder(list) {
    var featured = list.filter(function (p) { return p.featuredOnHomepage; })
        .sort(function (a, b) { return (a.homeSortOrder || 0) - (b.homeSortOrder || 0); });
    featured.forEach(function (p, i) { p.homeSortOrder = i; });
}

function persistWebsiteProjects(list, successMessage) {
    if (typeof setWebsiteProjects !== 'function') {
        alert('Could not save projects.');
        return Promise.resolve();
    }
    return setWebsiteProjects(list).then(function () {
        return renderAdminWebsiteProjects();
    }).then(function () {
        if (successMessage) alert(successMessage);
    }).catch(function (err) {
        alert('Failed to update homepage: ' + (err.message || 'Unknown error'));
    });
}

window.toggleWebsiteProjectHomepage = function (id) {
    if (typeof getWebsiteProjects !== 'function') return;
    var list = getWebsiteProjects().slice();
    var index = list.findIndex(function (p) { return String(p.id) === String(id); });
    if (index === -1) return;

    var project = list[index];
    var featured = list.filter(function (p) { return p.featuredOnHomepage; });

    if (project.featuredOnHomepage) {
        project.featuredOnHomepage = false;
        project.homeSortOrder = 0;
        normalizeHomepageOrder(list);
        persistWebsiteProjects(list, 'Project removed from homepage.');
        return;
    }

    if (featured.length >= 4) {
        alert('The homepage shows up to 4 projects. Remove one from the homepage first, then add this project.');
        return;
    }

    project.featuredOnHomepage = true;
    project.homeSortOrder = featured.length;
    normalizeHomepageOrder(list);
    persistWebsiteProjects(list, 'Project is now on the homepage. Refresh the public site to see it.');
};

window.changeWebsiteProjectCategory = function (id, category) {
    if (!category || typeof getWebsiteProjects !== 'function') return;
    var list = getWebsiteProjects().slice();
    var index = list.findIndex(function (p) { return String(p.id) === String(id); });
    if (index === -1) return;
    if (list[index].category === category) return;
    list[index].category = category;
    persistWebsiteProjects(list, 'Project category updated.');
};

window.moveWebsiteProjectHomepage = function (id, direction) {
    if (typeof getWebsiteProjects !== 'function') return;
    var list = getWebsiteProjects().slice();
    var featured = list.filter(function (p) { return p.featuredOnHomepage; })
        .sort(function (a, b) { return (a.homeSortOrder || 0) - (b.homeSortOrder || 0); });
    var idx = featured.findIndex(function (p) { return String(p.id) === String(id); });
    if (idx === -1) return;

    var newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= featured.length) return;

    var moved = featured.splice(idx, 1)[0];
    featured.splice(newIdx, 0, moved);
    featured.forEach(function (p, i) { p.homeSortOrder = i; });
    persistWebsiteProjects(list);
};

async function renderAdminFAQsInContent() {
    var tbody = document.getElementById('adminFAQsInContentBody');
    if (!tbody) return;
    var faqs = { general: [], services: [], process: [], style: [] };
    try {
        var response = await fetch((window.API_BASE || '') + '/api/faqs');
        if (response.ok) {
            faqs = await response.json();
        }
    } catch (e) { console.warn('Failed to fetch FAQs:', e); }
    
    var allFAQs = [];
    Object.keys(faqs).forEach(function(category) {
        if (Array.isArray(faqs[category])) {
            faqs[category].forEach(function(faq) {
                allFAQs.push({ category: category, ...faq });
            });
        }
    });
    
    tbody.innerHTML = allFAQs.length ? allFAQs.map(function (faq) {
        return '<tr>' +
            '<td>' + escapeHtml(faq.category || '') + '</td>' +
            '<td>' + escapeHtml(faq.question || '') + '</td>' +
            '<td>' + escapeHtml((faq.answer || '').substring(0, 100) + (faq.answer && faq.answer.length > 100 ? '...' : '')) + '</td>' +
            '<td>' +
            '<button class="btn-icon" onclick="editFAQInContent(\'' + escapeAttr(faq.category) + '\',\'' + escapeAttr(faq.id) + '\')" title="Edit FAQ"><i class="fas fa-edit"></i></button> ' +
            '<button class="btn-icon" onclick="deleteFAQInContent(\'' + escapeAttr(faq.category) + '\',\'' + escapeAttr(faq.id) + '\')" title="Delete FAQ"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="4" style="text-align:center;padding:40px;">No FAQs yet. Click "Add FAQ" to get started.</td></tr>';
}

async function renderAdminBlogPosts() {
    var tbody = document.getElementById('adminBlogPostsBody');
    if (!tbody) return;
    var posts = [];
    try {
        if (typeof getWebsiteBlogPosts === 'function') {
            posts = getWebsiteBlogPosts();
        }
    } catch (e) { posts = []; }
    tbody.innerHTML = posts.length ? posts.map(function (p) {
        var optimizedBlogImg = typeof ImageOptimizer !== 'undefined' && ImageOptimizer.optimizeImageUrl ? ImageOptimizer.optimizeImageUrl(p.image || '', 'BLOG') : (p.image || '');
        return '<tr>' +
            '<td><img src="' + escapeHtml(optimizedBlogImg) + '" alt="' + escapeHtml(p.title || '') + '" width="60" height="40" loading="lazy" style="width:60px;height:40px;object-fit:cover;border-radius:4px;"></td>' +
            '<td>' + escapeHtml(p.title || '') + '</td>' +
            '<td>' + escapeHtml(p.date || '') + '</td>' +
            '<td>' + escapeHtml((p.excerpt || '').substring(0, 100) + (p.excerpt && p.excerpt.length > 100 ? '...' : '')) + '</td>' +
            '<td>' +
            '<button class="btn-icon" onclick="editBlogPost(\'' + escapeAttr(String(p.id)) + '\')" title="Edit post"><i class="fas fa-edit"></i></button> ' +
            '<button class="btn-icon" onclick="deleteBlogPost(\'' + escapeAttr(String(p.id)) + '\')" title="Delete post"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="5" style="text-align:center;padding:40px;">No blog posts yet. Click "Add Blog Post" to get started.</td></tr>';
}

window.editBlogPost = function(id) {
    var list = typeof getWebsiteBlogPosts === 'function' ? getWebsiteBlogPosts() : [];
    var post = list.find(function(p) { return String(p.id) === String(id); });
    if (!post) return;
    
    var blogModal = document.getElementById('adminBlogPostModal');
    var blogForm = document.getElementById('adminBlogPostForm');
    var editIdField = document.getElementById('blogPostEditId');
    var modalTitle = blogModal.querySelector('h2');
    
    if (document.getElementById('blogPostTitle')) document.getElementById('blogPostTitle').value = post.title || '';
    if (document.getElementById('blogPostDate')) document.getElementById('blogPostDate').value = post.date || '';
    if (document.getElementById('blogPostAuthor')) document.getElementById('blogPostAuthor').value = post.author || '';
    if (document.getElementById('blogPostExcerpt')) document.getElementById('blogPostExcerpt').value = post.excerpt || '';
    if (editIdField) editIdField.value = String(post.id);
    if (modalTitle) modalTitle.textContent = 'Edit Blog Post';
    
    if (blogModal) blogModal.classList.add('open');
};

window.deleteBlogPost = function(id) {
    if (!confirm('Are you sure you want to delete this blog post?')) return;

    var list = typeof getWebsiteBlogPosts === 'function' ? getWebsiteBlogPosts() : [];
    list = list.filter(function(p) { return String(p.id) !== String(id); });

    if (typeof setWebsiteBlogPosts === 'function') {
        setWebsiteBlogPosts(list).then(function() {
            renderAdminBlogPosts();
        }).catch(function() {
            alert('Could not delete blog post.');
        });
    }
};

async function renderAdminVlogs() {
    var tbody = document.getElementById('adminVlogsBody');
    if (!tbody) return;
    var vlogs = [];
    try {
        var response = await fetch((window.API_BASE || '') + '/api/vlogs');
        if (response.ok) {
            vlogs = await response.json();
        }
    } catch (e) { vlogs = []; }
    tbody.innerHTML = vlogs.length ? vlogs.map(function (v) {
        var optimizedImg = typeof ImageOptimizer !== 'undefined' && ImageOptimizer.optimizeImageUrl ? ImageOptimizer.optimizeImageUrl(v.thumbnail || '', 'THUMBNAIL') : (v.thumbnail || '');
        return '<tr>' +
            '<td><img src="' + escapeHtml(optimizedImg) + '" alt="' + escapeHtml(v.title || '') + '" width="60" height="40" loading="lazy" style="width:60px;height:40px;object-fit:cover;border-radius:4px;"></td>' +
            '<td>' + escapeHtml(v.title || '') + '</td>' +
            '<td>' + escapeHtml(v.category || '') + '</td>' +
            '<td>' +
            '<button class="btn-icon" onclick="editVlog(\'' + escapeAttr(String(v._id)) + '\')" title="Edit vlog"><i class="fas fa-edit"></i></button> ' +
            '<button class="btn-icon" onclick="deleteVlog(\'' + escapeAttr(String(v._id)) + '\')" title="Delete vlog"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="4" style="text-align:center;padding:40px;">No vlogs yet. Click "Add VLog" to get started.</td></tr>';
}

window.editVlog = function(id) {
    fetch((window.API_BASE || '') + '/api/vlogs')
        .then(function(r) { return r.json(); })
        .then(function(vlogs) {
            var vlog = vlogs.find(function(v) { return String(v._id) === String(id); });
            if (!vlog) return;

            var vlogModal = document.getElementById('adminVlogModal');
            var vlogForm = document.getElementById('adminVlogForm');
            var editIdField = document.getElementById('vlogEditId');
            var modalTitle = vlogModal.querySelector('h2');

            if (document.getElementById('vlogTitle')) document.getElementById('vlogTitle').value = vlog.title || '';
            if (document.getElementById('vlogYoutubeUrl')) document.getElementById('vlogYoutubeUrl').value = vlog.youtubeUrl || '';
            if (document.getElementById('vlogCategory')) document.getElementById('vlogCategory').value = vlog.category || '';
            if (document.getElementById('vlogDescription')) document.getElementById('vlogDescription').value = vlog.description || '';
            if (editIdField) editIdField.value = String(vlog._id);
            if (modalTitle) modalTitle.textContent = 'Edit VLog';

            if (vlogModal) vlogModal.classList.add('open');
        });
};

window.deleteVlog = function(id) {
    if (!confirm('Are you sure you want to delete this vlog?')) return;

    fetch((window.API_BASE || '') + '/api/vlogs')
        .then(function(r) { return r.json(); })
        .then(function(vlogs) {
            vlogs = vlogs.filter(function(v) { return String(v._id) !== String(id); });

            var token = sessionStorage.getItem('authToken');
            return fetch((window.API_BASE || '') + '/api/admin/vlogs', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + token
                },
                body: JSON.stringify(vlogs)
            });
        })
        .then(function(response) {
            if (response.ok) {
                renderAdminVlogs();
            } else {
                alert('Could not delete vlog.');
            }
        })
        .catch(function() {
            alert('Could not delete vlog.');
        });
};

// Hero Carousel Management
async function renderAdminCarousel() {
    var tbody = document.getElementById('adminCarouselBody');
    if (!tbody) return;
    var carouselItems = [];
    try {
        var response = await fetch((window.API_BASE || '') + '/api/hero-carousel');
        if (response.ok) {
            carouselItems = await response.json();
        }
    } catch (e) { carouselItems = []; }
    tbody.innerHTML = carouselItems.length ? carouselItems.map(function (item) {
        var optimizedImg = typeof ImageOptimizer !== 'undefined' && ImageOptimizer.optimizeImageUrl ? ImageOptimizer.optimizeImageUrl(item.image || '', 'THUMBNAIL') : (item.image || '');
        return '<tr>' +
            '<td><img src="' + escapeHtml(optimizedImg) + '" alt="' + escapeHtml(item.title || '') + '" width="60" height="40" loading="lazy" style="width:60px;height:40px;object-fit:cover;border-radius:4px;"></td>' +
            '<td>' + escapeHtml(item.category || '') + '</td>' +
            '<td>' + escapeHtml(item.title || '') + '</td>' +
            '<td>' + escapeHtml((item.description || '').substring(0, 80) + (item.description && item.description.length > 80 ? '...' : '')) + '</td>' +
            '<td>' + escapeHtml(String(item.sortOrder || 0)) + '</td>' +
            '<td>' + (item.isActive ? '<span style="color:#20c4b4;">Active</span>' : '<span style="color:#ef4444;">Inactive</span>') + '</td>' +
            '<td>' +
            '<button class="btn-icon" onclick="editCarouselItem(\'' + escapeAttr(String(item._id)) + '\')" title="Edit"><i class="fas fa-edit"></i></button> ' +
            '<button class="btn-icon" onclick="deleteCarouselItem(\'' + escapeAttr(String(item._id)) + '\')" title="Delete"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="7" style="text-align:center;padding:40px;">No carousel images yet. Click "Add Image" to get started.</td></tr>';
}

window.editCarouselItem = function(id) {
    fetch((window.API_BASE || '') + '/api/hero-carousel')
        .then(function(r) { return r.json(); })
        .then(function(items) {
            var item = items.find(function(i) { return String(i._id) === String(id); });
            if (!item) return;

            var carouselModal = document.getElementById('adminCarouselModal');
            var carouselForm = document.getElementById('adminCarouselForm');
            var editIdField = document.getElementById('carouselEditId');
            var modalTitle = carouselModal.querySelector('h2');

            if (document.getElementById('carouselImage')) document.getElementById('carouselImage').value = item.image || '';
            if (document.getElementById('carouselImageUrl')) document.getElementById('carouselImageUrl').value = item.image || '';
            if (document.getElementById('carouselCategory')) document.getElementById('carouselCategory').value = item.category || '';
            if (document.getElementById('carouselTitle')) document.getElementById('carouselTitle').value = item.title || '';
            if (document.getElementById('carouselDescription')) document.getElementById('carouselDescription').value = item.description || '';
            if (document.getElementById('carouselProjectId')) document.getElementById('carouselProjectId').value = item.projectId || '';
            if (document.getElementById('carouselSortOrder')) document.getElementById('carouselSortOrder').value = item.sortOrder || 0;
            if (document.getElementById('carouselIsActive')) document.getElementById('carouselIsActive').checked = item.isActive;
            if (editIdField) editIdField.value = String(item._id);
            if (modalTitle) modalTitle.textContent = 'Edit Carousel Image';

            // Show image preview if exists
            var photoPreview = document.getElementById('carouselImagePreview');
            var photoPreviewImg = document.getElementById('carouselImagePreviewImg');
            if (item.image) {
                photoPreviewImg.src = item.image;
                photoPreview.style.display = 'block';
            } else {
                photoPreview.style.display = 'none';
            }

            if (carouselModal) carouselModal.classList.add('open');
        });
};

window.deleteCarouselItem = function(id) {
    if (!confirm('Are you sure you want to delete this carousel image?')) return;
    var token = sessionStorage.getItem('token');
    fetch((window.API_BASE || '') + '/api/admin/hero-carousel/' + id, {
        method: 'DELETE',
        headers: {
            'Authorization': 'Bearer ' + token
        }
    })
    .then(function(response) {
        if (response.ok) {
            renderAdminCarousel();
        } else {
            alert('Could not delete carousel image.');
        }
    })
    .catch(function() {
        alert('Could not delete carousel image.');
    });
};

async function renderAdminWebsiteServices() {
    var tbody = document.getElementById('adminWebsiteServicesBody');
    if (!tbody) return;
    var services = [];
    try {
        if (typeof getWebsiteServices === 'function') {
            services = getWebsiteServices();
        }
    } catch (e) { services = []; }
    tbody.innerHTML = services.length ? services.map(function (s) {
        var optimizedImg = typeof ImageOptimizer !== 'undefined' && ImageOptimizer.optimizeImageUrl ? ImageOptimizer.optimizeImageUrl(s.image || '', 'THUMBNAIL') : (s.image || '');
        return '<tr>' +
            '<td><img src="' + escapeHtml(optimizedImg) + '" alt="' + escapeHtml(s.title || '') + '" width="60" height="40" loading="lazy" style="width:60px;height:40px;object-fit:cover;border-radius:4px;"></td>' +
            '<td>' + escapeHtml(s.title || '') + '</td>' +
            '<td>' + escapeHtml(s.category || '') + '</td>' +
            '<td>' + escapeHtml((s.description || '').substring(0, 100) + (s.description && s.description.length > 100 ? '...' : '')) + '</td>' +
            '<td>' +
            '<button class="btn-icon" onclick="editWebsiteService(\'' + escapeAttr(String(s.id)) + '\')" title="Edit service"><i class="fas fa-edit"></i></button> ' +
            '<button class="btn-icon" onclick="deleteWebsiteService(\'' + escapeAttr(String(s.id)) + '\')" title="Delete service"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="5" style="text-align:center;padding:40px;">No services yet. Click "Add Website Service" to get started.</td></tr>';
}

window.editWebsiteService = function(id) {
    var list = typeof getWebsiteServices === 'function' ? getWebsiteServices() : [];
    var service = list.find(function(s) { return String(s.id) === String(id); });
    if (!service) return;
    
    var servModal = document.getElementById('adminWebsiteServiceModal');
    var servForm = document.getElementById('adminWebsiteServiceForm');
    var modalTitle = servModal.querySelector('h2');
    
    if (document.getElementById('webServiceTitle')) document.getElementById('webServiceTitle').value = service.title || '';
    if (document.getElementById('webServiceCategory')) document.getElementById('webServiceCategory').value = service.category || '';
    if (document.getElementById('webServiceDescription')) document.getElementById('webServiceDescription').value = service.description || '';
    if (modalTitle) modalTitle.textContent = 'Edit Website Service';
    
    if (servModal) servModal.classList.add('open');
};

window.deleteWebsiteService = function(id) {
    if (!confirm('Are you sure you want to delete this service?')) return;
    
    var list = typeof getWebsiteServices === 'function' ? getWebsiteServices() : [];
    list = list.filter(function(s) { return String(s.id) !== String(id); });
    
    if (typeof setWebsiteServices === 'function') {
        setWebsiteServices(list).then(function() {
            renderAdminWebsiteServices();
        }).catch(function() {
            alert('Could not delete service.');
        });
    }
};

window.editFAQInContent = function(category, id) {
    // Redirect to the FAQ management section
    var faqSection = document.getElementById('admin-faq');
    if (faqSection) {
        // Hide all sections
        document.querySelectorAll('.portal-section').forEach(function(sec) {
            sec.style.display = 'none';
        });
        // Show FAQ section
        faqSection.style.display = 'block';
        // Update sidebar active state
        document.querySelectorAll('.sidebar-nav a[data-section]').forEach(function(a) {
            a.classList.toggle('active', a.getAttribute('data-section') === 'admin-faq');
        });
        // Trigger edit
        if (typeof editFAQ === 'function') {
            editFAQ(category, id);
        }
    }
};

window.deleteFAQInContent = function(category, id) {
    if (!confirm('Are you sure you want to delete this FAQ?')) return;
    
    apiFetch('/api/faqs/' + category + '/' + id, { method: 'DELETE' })
        .then(function (r) { return r.json().then(function (data) { if (!r.ok) throw data; return data; }); })
        .then(function () {
            renderAdminFAQsInContent();
            alert('FAQ deleted successfully!');
        })
        .catch(function (err) { alert('Error: ' + (err.error || err.message || 'Unknown error')); });
};

window.editWebsiteProject = function(id) {
    var list = typeof getWebsiteProjects === 'function' ? getWebsiteProjects() : [];
    var project = list.find(function(p) { return String(p.id) === String(id); });
    if (!project) return;
    
    var webProjModal = document.getElementById('adminWebsiteProjectModal');
    var webProjForm = document.getElementById('adminWebsiteProjectForm');
    var editIdField = document.getElementById('webProjectEditId');
    var modalTitle = webProjModal.querySelector('h2');
    
    if (document.getElementById('webProjectTitle')) document.getElementById('webProjectTitle').value = project.title || '';
    if (document.getElementById('webProjectSlug')) document.getElementById('webProjectSlug').value = project.slug || '';
    if (document.getElementById('webProjectCategory') && typeof renderCategorySelectOptions === 'function') {
        document.getElementById('webProjectCategory').innerHTML = renderCategorySelectOptions(project.category || '', true);
    } else if (document.getElementById('webProjectCategory')) {
        document.getElementById('webProjectCategory').value = project.category || '';
    }
    if (document.getElementById('webProjectCategorySecondary')) document.getElementById('webProjectCategorySecondary').value = project.categorySecondary || '';
    if (document.getElementById('webProjectDescription')) document.getElementById('webProjectDescription').value = project.description || '';
    if (document.getElementById('webProjectLocation')) document.getElementById('webProjectLocation').value = project.location || '';
    if (document.getElementById('webProjectCost')) document.getElementById('webProjectCost').value = project.projectCost || project.cost || project.budget || '';
    if (document.getElementById('webProjectArea')) document.getElementById('webProjectArea').value = project.area || '';
    if (document.getElementById('webProjectCompletionDate')) document.getElementById('webProjectCompletionDate').value = project.completionDate || '';
    if (document.getElementById('webProjectIsPublished')) document.getElementById('webProjectIsPublished').checked = project.isPublished !== false;
    var legacyShowcaseImage = project.heroImage || project.image ||
        (project.asDesignedImages && project.asDesignedImages[0]) ||
        (project.projectImages && project.projectImages[0]) ||
        (project.asBuiltImages && project.asBuiltImages[0]);
    var editorShowcaseSections = project.showcaseSections && project.showcaseSections.length
        ? project.showcaseSections
        : (legacyShowcaseImage ? [{ image: legacyShowcaseImage, explanation: project.description || '' }] : []);
    renderWebProjectShowcaseSections(editorShowcaseSections);
    webProjectGalleryEditState = (project.galleryImages || []).filter(Boolean).slice();
    renderWebProjectGalleryImages();
    var galleryInput = document.getElementById('webProjectGalleryImages');
    if (galleryInput) galleryInput.value = '';
    var galleryPendingPreview = document.getElementById('webProjectGalleryPendingPreview');
    if (galleryPendingPreview) galleryPendingPreview.innerHTML = '';
    var showcaseFileInputs = document.querySelectorAll('#webProjectShowcaseSections [data-showcase-file]');
    showcaseFileInputs.forEach(function (input) { input.value = ''; });
    
    // Load metrics if they exist
    if (project.metrics) {
        if (document.getElementById('webProjectMetricCost')) document.getElementById('webProjectMetricCost').value = project.metrics.costEfficiency || '';
        if (document.getElementById('webProjectMetricSustainability')) document.getElementById('webProjectMetricSustainability').value = project.metrics.sustainability || '';
        if (document.getElementById('webProjectMetricInnovation')) document.getElementById('webProjectMetricInnovation').value = project.metrics.innovation || '';
    }
    
    if (editIdField) editIdField.value = String(project.id);
    if (modalTitle) modalTitle.textContent = 'Edit Website Project';

    var designedInput = document.getElementById('webProjectAsDesignedImages');
    var builtInput = document.getElementById('webProjectAsBuiltImages');
    if (designedInput) designedInput.value = '';
    if (builtInput) builtInput.value = '';

    resetWebProjectImageEditState(
        project.asDesignedImages || project.projectImages || [],
        project.asBuiltImages || []
    );
    renderWebProjectSavedImageGalleries();

    if (webProjModal) webProjModal.classList.add('open');
};

window.deleteWebsiteProject = function(id) {
    if (!confirm('Are you sure you want to delete this website project?')) return;
    
    var list = typeof getWebsiteProjects === 'function' ? getWebsiteProjects() : [];
    var index = list.findIndex(function(p) { return String(p.id) === String(id); });
    if (index !== -1) {
        list.splice(index, 1);
        if (typeof setWebsiteProjects === 'function') {
            setWebsiteProjects(list).then(function() {
                renderAdminWebsiteProjects();
                alert('Website project deleted successfully!');
            }).catch(function() { alert('Could not delete project.'); });
        }
    }
};

function setupAboutPageContentAdmin() {
    var form = document.getElementById('adminAboutContentForm');
    var roster = document.getElementById('adminAboutTeamRoster');
    if (!form || form._wired) return;
    form._wired = true;
    var token = sessionStorage.getItem('authToken');
    var aboutState = {
        philosophy: { image: '', explanation: '' },
        approach: { image: '', explanation: '' }
    };
    var defaultCopy = {
        philosophy: 'We believe architecture is more than construction. It is the art of shaping environments that influence how people live, work, interact and experience space. Every project should express its purpose, respond to its context and make daily life better.',
        approach: "We begin by listening and understanding each client's aspirations, site, budget and objectives. Through research and design exploration, we develop practical, considered solutions, then coordinate the technical work, approvals, costing and delivery to carry the design through to completion."
    };

    function setAboutImagePreview(key, url) {
        var preview = document.getElementById('about' + (key === 'philosophy' ? 'Philosophy' : 'Approach') + 'ImagePreview');
        if (!preview) return;
        if (url) {
            preview.src = url;
            preview.hidden = false;
        } else {
            preview.removeAttribute('src');
            preview.hidden = true;
        }
    }

    fetch((window.API_BASE || '') + '/api/site/about')
        .then(function (response) {
            if (!response.ok) throw new Error('Could not load About page content');
            return response.json();
        })
        .then(function (data) {
            ['philosophy', 'approach'].forEach(function (key) {
                aboutState[key] = Object.assign(aboutState[key], data[key] || {});
                var copy = document.getElementById(key === 'philosophy' ? 'aboutPhilosophyExplanation' : 'aboutApproachExplanation');
                if (copy) copy.value = aboutState[key].explanation || defaultCopy[key];
                setAboutImagePreview(key, aboutState[key].image);
            });
        })
        .catch(function (error) {
            console.error('Failed to load About page content:', error);
            alert('Could not load About page content: ' + error.message);
        });

    ['philosophy', 'approach'].forEach(function (key) {
        var input = document.getElementById(key === 'philosophy' ? 'aboutPhilosophyImageFile' : 'aboutApproachImageFile');
        if (input) input.addEventListener('change', function () {
            if (input.files && input.files[0]) setAboutImagePreview(key, URL.createObjectURL(input.files[0]));
        });
    });

    function uploadAboutImage(file) {
        var data = new FormData();
        data.append('image', file);
        return fetch((window.API_BASE || '') + '/api/upload-image', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + token },
            body: data
        }).then(function (response) {
            return response.json().then(function (body) {
                if (!response.ok) throw new Error(body.details || body.error || 'Image upload failed');
                if (!body.url) throw new Error('Image upload completed without returning a URL');
                return body.url;
            });
        });
    }

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        var philosophyCopy = document.getElementById('aboutPhilosophyExplanation').value.trim();
        var approachCopy = document.getElementById('aboutApproachExplanation').value.trim();
        var philosophyFile = document.getElementById('aboutPhilosophyImageFile').files[0];
        var approachFile = document.getElementById('aboutApproachImageFile').files[0];
        var uploads = [
            philosophyFile ? uploadAboutImage(philosophyFile) : Promise.resolve(aboutState.philosophy.image),
            approachFile ? uploadAboutImage(approachFile) : Promise.resolve(aboutState.approach.image)
        ];
        Promise.all(uploads).then(function (urls) {
            return fetch((window.API_BASE || '') + '/api/admin/site/about', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                body: JSON.stringify({
                    philosophy: { image: urls[0], explanation: philosophyCopy },
                    approach: { image: urls[1], explanation: approachCopy }
                })
            }).then(function (response) {
                return response.json().then(function (body) {
                    if (!response.ok) throw new Error(body.error || 'Could not save About page content');
                    aboutState = { philosophy: body.philosophy, approach: body.approach };
                    setAboutImagePreview('philosophy', urls[0]);
                    setAboutImagePreview('approach', urls[1]);
                    document.getElementById('aboutPhilosophyImageFile').value = '';
                    document.getElementById('aboutApproachImageFile').value = '';
                    alert('About page sections saved.');
                });
            });
        }).catch(function (error) {
            alert('Could not save About page sections: ' + error.message);
        });
    });

    function renderRoster(members) {
        if (!roster) return;
        roster.innerHTML = members.map(function (member) {
            var photo = member.photo || '';
            return '<div class="about-admin-team-member" data-team-id="' + escapeAttr(String(member._id)) + '">' +
                '<img class="about-admin-team-preview" src="' + escapeAttr(photo) + '" alt=""' + (photo ? '' : ' hidden') + '>' +
                '<div class="about-admin-team-fields">' +
                '<label>Name<input type="text" data-team-name value="' + escapeAttr(member.name || '') + '" required></label>' +
                '<p class="about-admin-team-role">' + escapeHtml(member.role || '') + '</p>' +
                '<label>Photo<input type="file" data-team-photo accept="image/*"></label>' +
                '<button type="button" class="btn btn-primary" data-team-save>Save member</button>' +
                '</div></div>';
        }).join('');
    }

    function loadAboutRoster() {
        if (!roster) return Promise.resolve();
        return fetch((window.API_BASE || '') + '/api/admin/about/team', {
            headers: { Authorization: 'Bearer ' + token }
        }).then(function (response) {
            return response.json().then(function (members) {
                if (!response.ok) throw new Error(members.error || 'Could not load the team roster');
                renderRoster(members);
            });
        }).catch(function (error) {
            roster.innerHTML = '<p class="error-message">Could not load About page team roster.</p>';
            console.error(error);
        });
    }

    if (roster) {
        roster.addEventListener('change', function (event) {
            if (!event.target.matches('[data-team-photo]') || !event.target.files[0]) return;
            var preview = event.target.closest('.about-admin-team-member').querySelector('.about-admin-team-preview');
            preview.src = URL.createObjectURL(event.target.files[0]);
            preview.hidden = false;
        });
        roster.addEventListener('click', function (event) {
            var button = event.target.closest('[data-team-save]');
            if (!button) return;
            var card = button.closest('.about-admin-team-member');
            var fileInput = card.querySelector('[data-team-photo]');
            var file = fileInput.files[0];
            if (file && file.size > 50 * 1024 * 1024) {
                alert('Team image is too large (max 50MB).');
                return;
            }
            button.disabled = true;
            var imagePromise = file ? uploadAboutImage(file) : Promise.resolve(null);
            imagePromise.then(function (photo) {
                var update = {
                    name: card.querySelector('[data-team-name]').value.trim()
                };
                if (!update.name) throw new Error('Name is required.');
                if (photo) update.photo = photo;
                return fetch((window.API_BASE || '') + '/api/team/' + encodeURIComponent(card.getAttribute('data-team-id')), {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                    body: JSON.stringify(update)
                }).then(function (response) {
                    return response.json().then(function (body) {
                        if (!response.ok) throw new Error(body.error || 'Could not save team member');
                        return loadAboutRoster();
                    });
                });
            }).then(function () {
                alert('Team member updated.');
            }).catch(function (error) {
                alert('Could not save team member: ' + error.message);
            }).finally(function () {
                button.disabled = false;
            });
        });
        loadAboutRoster();
    }
}

async function loadAdminDashboard() {
    // First, refresh data from backend to clear stale localStorage
    var token = sessionStorage.getItem('authToken');
    if (token) {
        try {
            var bootstrapData = await fetch((window.API_BASE || '') + '/api/portal/bootstrap', {
                headers: { Authorization: 'Bearer ' + token }
            });
            if (bootstrapData.ok) {
                var data = await bootstrapData.json();
                Object.keys(data).forEach(function (k) {
                    __portalCache[k] = data[k];
                    // Don't sync keys that shouldn't be synced to backend
                    // Only update cache to avoid 400 errors on unsupported keys
                });
            }
        } catch (e) {
            console.warn('Failed to refresh bootstrap data:', e);
        }
    }

    try {
        if (typeof loadWebsiteProjects === 'function') await loadWebsiteProjects(true);
        if (typeof loadWebsiteServices === 'function') await loadWebsiteServices();
        if (typeof loadWebsiteBlogPosts === 'function') await loadWebsiteBlogPosts();
    } catch (e) { console.warn(e); }

    var directoryUsers = [];
    try {
        var ur = await fetch((window.API_BASE || '') + '/api/admin/users', { headers: { Authorization: 'Bearer ' + sessionStorage.getItem('authToken') } });
        if (ur.ok) directoryUsers = await ur.json();
    } catch (e) { console.warn(e); }
    __portalCache.portalUsers = directoryUsers;
    renderAdminUsers(document.querySelector('.users-list tbody'), directoryUsers);
    
    // Update admin dashboard stats
    var clients = directoryUsers.filter(function (u) { return u.role && u.role.toLowerCase() === 'client'; });
    var totalClientsEl = document.getElementById('totalClients');
    if (totalClientsEl) totalClientsEl.textContent = String(clients.length);
    
    // Client projects (not website portfolio) — count non-completed as active
    await window.refreshAdminActiveProjectsCount();

    window._adminProjectFilter = 'all';
    window.renderAdminProjectsTable();

    await loadAdminWorkforceOverview();
    var adminAddWorkerBtn = document.getElementById('adminAddWorkerBtn');
    if (adminAddWorkerBtn && !adminAddWorkerBtn._wired) {
        adminAddWorkerBtn._wired = true;
        adminAddWorkerBtn.addEventListener('click', function () {
            alert('Workers are registered by foremen on site. Open Foreman Management to assign a foreman, then use the foreman Worker Registration page.');
        });
    }
    var adminAttendanceReportBtn = document.getElementById('adminAttendanceReportBtn');
    if (adminAttendanceReportBtn && !adminAttendanceReportBtn._wired) {
        adminAttendanceReportBtn._wired = true;
        adminAttendanceReportBtn.addEventListener('click', async function () {
            try {
                var r = await fetch((window.API_BASE || '') + '/api/attendance/stats', {
                    headers: { Authorization: 'Bearer ' + sessionStorage.getItem('authToken') }
                });
                var s = r.ok ? await r.json() : {};
                alert('Today\'s attendance\nPresent: ' + (s.present || 0) + '\nLate: ' + (s.late || 0) + '\nAbsent: ' + (s.absent || 0));
            } catch (e) {
                alert('Could not load attendance report.');
            }
        });
    }

    var adminProjTabs = document.querySelectorAll('#adminProjectFilterTabs .filter-btn');
    adminProjTabs.forEach(function (btn) {
        btn.addEventListener('click', function () {
            adminProjTabs.forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
            window._adminProjectFilter = btn.getAttribute('data-filter') || 'all';
            window.renderAdminProjectsTable();
        });
    });

    var assignSel = document.getElementById('assignProjectName');
    if (assignSel) {
        window.populateProjectDropdown('assignProjectName');
    }

    renderAdminInvoices(document.getElementById('adminInvoicesBody'));

    var careersBody = document.getElementById('adminCareersBody');
    var apps = [];
    try {
        var cr = await fetch((window.API_BASE || '') + '/api/admin/career-applications', { headers: { Authorization: 'Bearer ' + sessionStorage.getItem('authToken') } });
        console.log('Career applications response:', cr.status);
        if (cr.ok) {
            apps = await cr.json();
            console.log('Loaded', apps.length, 'career applications');
        } else {
            console.error('Career applications server error:', cr.status);
            var errorData = await cr.json().catch(() => ({}));
            console.error('Error details:', errorData);
            apps = getStored('careerApplications', []);
        }
    } catch (e) { 
        console.error('Career applications fetch error:', e.message || e);
        apps = getStored('careerApplications', []); 
    }
    careersBody.innerHTML = apps.length ? apps.map(function (a) {
        var id = escapeAttr(String(a.id || a._id || ''));
        return '<tr>' +
            '<td>' + escapeHtml(a.name || '') + '</td>' +
            '<td>' + escapeHtml(a.email || '') + '</td>' +
            '<td>' + escapeHtml(a.type || '') + '</td>' +
            '<td>' + escapeHtml(a.campus || '-') + '</td>' +
            '<td>' + escapeHtml(a.yearOfStudy || '-') + '</td>' +
            '<td>' + (a.date ? new Date(a.date).toLocaleDateString() : '') + '</td>' +
            '<td class="career-actions"><button type="button" class="btn btn-sm btn-secondary" data-career-action="view" data-id="' + id + '"><i class="fas fa-eye"></i> View</button> <button type="button" class="btn btn-sm btn-danger" data-career-action="delete" data-id="' + id + '"><i class="fas fa-trash"></i> Delete</button></td>' +
            '</tr>';
    }).join('') : '<tr><td colspan="7">No applications yet.</td></tr>';

    var totalUsersEl = document.getElementById('totalUsers');
    // Filter to show only admin, employees, and foreman (exclude clients)
    var teamMembers = directoryUsers.filter(function(u) {
        var role = (u.role || '').toLowerCase();
        return role === 'admin' || role === 'employee' || role === 'foreman';
    });
    if (totalUsersEl) totalUsersEl.textContent = String(teamMembers.length);

    updateFinancialSummary();

    if (typeof window.refreshAdminPendingTasksCount === 'function') {
        window.refreshAdminPendingTasksCount();
    } else {
        var pendingTasksEl = document.getElementById('pendingTasks');
        var tasks = getStored('adminTasks', []) || [];
        var pendingTaskCount = tasks.filter(function (t) {
            var s = String(t.status || 'pending').toLowerCase();
            return s === 'pending' || s === 'in-progress';
        }).length;
        if (pendingTasksEl) pendingTasksEl.textContent = String(pendingTaskCount);
    }

    await renderAdminEnquiries();
    await renderPendingApprovals();
    await renderAdminWebsiteProjects();
    await renderAdminWebsiteServices();
    await renderAdminFAQsInContent();
    await renderAdminBlogPosts();
    await renderAdminVlogs();
    await renderAdminCarousel();

    // Website project/service modals
    var addWebProjBtn = document.getElementById('adminAddWebsiteProjectBtn');
    var addWebServBtn = document.getElementById('adminAddWebsiteServiceBtn');
    var webProjModal = document.getElementById('adminWebsiteProjectModal');
    var webServModal = document.getElementById('adminWebsiteServiceModal');
    var webProjForm = document.getElementById('adminWebsiteProjectForm');
    var webServForm = document.getElementById('adminWebsiteServiceForm');
    if (addWebProjBtn && webProjModal) addWebProjBtn.addEventListener('click', function () {
        if (webProjForm) webProjForm.reset();
        var editIdField = document.getElementById('webProjectEditId');
        if (editIdField) editIdField.value = '';
        var hint = document.getElementById('webProjectExistingImagesHint');
        if (hint) hint.textContent = '';
        var designedInput = document.getElementById('webProjectAsDesignedImages');
        var builtInput = document.getElementById('webProjectAsBuiltImages');
        if (designedInput) designedInput.value = '';
        if (builtInput) builtInput.value = '';
        resetWebProjectImageEditState([], []);
        renderWebProjectSavedImageGalleries();
        renderWebProjectShowcaseSections([]);
        webProjectGalleryEditState = [];
        renderWebProjectGalleryImages();
        var pendingGalleryPreview = document.getElementById('webProjectGalleryPendingPreview');
        if (pendingGalleryPreview) pendingGalleryPreview.innerHTML = '';
        var modalTitle = webProjModal.querySelector('h2');
        if (modalTitle) modalTitle.textContent = 'Add Website Project';
        if (typeof renderCategorySelectOptions === 'function') {
            var catSel = document.getElementById('webProjectCategory');
            if (catSel) catSel.innerHTML = renderCategorySelectOptions('', false);
        }
        webProjModal.classList.add('open');
    });
    if (addWebServBtn && webServModal) addWebServBtn.addEventListener('click', function () { if (webServForm) webServForm.reset(); webServModal.classList.add('open'); });
    document.querySelectorAll('[data-close="adminWebsiteProjectModal"]').forEach(function (el) { el.addEventListener('click', function () { webProjModal.classList.remove('open'); }); });
    document.querySelectorAll('[data-close="adminWebsiteServiceModal"]').forEach(function (el) { el.addEventListener('click', function () { webServModal.classList.remove('open'); }); });
    if (webProjModal) webProjModal.addEventListener('click', function (e) { if (e.target === webProjModal) webProjModal.classList.remove('open'); });
    if (webServModal) webServModal.addEventListener('click', function (e) { if (e.target === webServModal) webServModal.classList.remove('open'); });

    var showcaseContainer = document.getElementById('webProjectShowcaseSections');
    var addShowcaseButton = document.getElementById('webProjectAddShowcaseSection');
    var previewShowcaseButton = document.getElementById('webProjectPreviewShowcase');
    if (addShowcaseButton && showcaseContainer) {
        addShowcaseButton.addEventListener('click', function () {
            var index = showcaseContainer.querySelectorAll('[data-showcase-item]').length;
            showcaseContainer.insertAdjacentHTML('beforeend',
                '<article class="admin-showcase-item" data-showcase-item>' +
                '<div class="admin-showcase-item-heading"><strong>Section ' + (index + 1) + '</strong>' +
                '<button type="button" class="admin-project-image-remove" data-showcase-action="up" aria-label="Move section up"' + (index === 0 ? ' disabled' : '') + '>↑</button>' +
                '<button type="button" class="admin-project-image-remove" data-showcase-action="down" aria-label="Move section down" disabled>↓</button>' +
                '<button type="button" class="admin-project-image-remove" data-showcase-action="remove" aria-label="Remove section">&times;</button></div>' +
                '<label>Image URL<input type="url" data-showcase-url placeholder="Upload an image or paste an image URL"></label>' +
                '<label>Upload replacement image<input type="file" accept="image/*" data-showcase-file></label>' +
                '<div class="admin-showcase-image-preview admin-showcase-image-empty">Image preview</div>' +
                '<label>Explanation<textarea rows="3" data-showcase-explanation></textarea></label></article>');
            var rows = showcaseContainer.querySelectorAll('[data-showcase-item]');
            if (rows.length > 1) rows[rows.length - 2].querySelector('[data-showcase-action="down"]').disabled = false;
        });
        showcaseContainer.addEventListener('click', function (event) {
            var button = event.target.closest('[data-showcase-action]');
            if (!button) return;
            var item = button.closest('[data-showcase-item]');
            var action = button.getAttribute('data-showcase-action');
            if (action === 'remove') {
                item.remove();
            } else if (action === 'up' && item.previousElementSibling) {
                showcaseContainer.insertBefore(item, item.previousElementSibling);
            } else if (action === 'down' && item.nextElementSibling) {
                showcaseContainer.insertBefore(item.nextElementSibling, item);
            }
            Array.prototype.forEach.call(showcaseContainer.querySelectorAll('[data-showcase-item]'), function (row, index, rows) {
                row.querySelector('strong').textContent = 'Section ' + (index + 1);
                row.querySelector('[data-showcase-action="up"]').disabled = index === 0;
                row.querySelector('[data-showcase-action="down"]').disabled = index === rows.length - 1;
            });
        });
        showcaseContainer.addEventListener('change', function (event) {
            var item = event.target.closest('[data-showcase-item]');
            if (!item) return;
            var preview = item.querySelector('.admin-showcase-image-preview');
            if (event.target.matches('[data-showcase-url]')) {
                var fileInput = item.querySelector('[data-showcase-file]');
                if (fileInput.files && fileInput.files.length) return;
                if (!event.target.value.trim()) {
                    preview.outerHTML = '<div class="admin-showcase-image-preview admin-showcase-image-empty">Image preview</div>';
                } else {
                    if (preview.tagName !== 'IMG') {
                        preview = document.createElement('img');
                        preview.className = 'admin-showcase-image-preview';
                        item.insertBefore(preview, item.querySelector('[data-showcase-explanation]').parentNode);
                    }
                    preview.src = event.target.value.trim();
                }
                return;
            }
            if (!event.target.matches('[data-showcase-file]') || !event.target.files[0]) return;
            if (preview.tagName !== 'IMG') {
                preview = document.createElement('img');
                preview.className = 'admin-showcase-image-preview';
                item.insertBefore(preview, item.querySelector('[data-showcase-explanation]').parentNode);
            }
            preview.src = URL.createObjectURL(event.target.files[0]);
        });
    }
    var galleryInput = document.getElementById('webProjectGalleryImages');
    var galleryPreview = document.getElementById('webProjectGalleryPreview');
    var galleryPendingPreview = document.getElementById('webProjectGalleryPendingPreview');
    if (galleryInput && galleryPendingPreview) {
        galleryInput.addEventListener('change', function () {
            galleryPendingPreview.innerHTML = Array.prototype.map.call(galleryInput.files || [], function (file) {
                return '<div class="admin-project-image-item"><img src="' + escapeAttr(URL.createObjectURL(file)) +
                    '" alt="New gallery image preview" width="400" height="300"></div>';
            }).join('');
        });
    }
    if (galleryPreview) {
        galleryPreview.addEventListener('click', function (event) {
            var button = event.target.closest('[data-gallery-action]');
            if (!button) return;
            var index = Number(button.getAttribute('data-index'));
            var action = button.getAttribute('data-gallery-action');
            if (action === 'remove') webProjectGalleryEditState.splice(index, 1);
            if (action === 'up' && index > 0) {
                var previous = webProjectGalleryEditState[index - 1];
                webProjectGalleryEditState[index - 1] = webProjectGalleryEditState[index];
                webProjectGalleryEditState[index] = previous;
            }
            if (action === 'down' && index < webProjectGalleryEditState.length - 1) {
                var next = webProjectGalleryEditState[index + 1];
                webProjectGalleryEditState[index + 1] = webProjectGalleryEditState[index];
                webProjectGalleryEditState[index] = next;
            }
            renderWebProjectGalleryImages();
        });
    }
    if (previewShowcaseButton) previewShowcaseButton.addEventListener('click', function () {
        var items = showcaseContainer ? Array.prototype.slice.call(showcaseContainer.querySelectorAll('[data-showcase-item]')) : [];
        var preview = document.getElementById('webProjectShowcasePreview');
        if (!preview) return;
        preview.innerHTML = items.map(function (item, index) {
            var url = item.querySelector('[data-showcase-url]').value.trim();
            var file = item.querySelector('[data-showcase-file]').files[0];
            var explanation = item.querySelector('[data-showcase-explanation]').value;
            if (file) url = URL.createObjectURL(file);
            return '<div class="admin-showcase-preview-row' + (index % 2 ? ' is-reversed' : '') + '">' +
                (url ? '<img src="' + escapeAttr(url) + '" alt="Showcase preview">' : '<div class="admin-showcase-image-empty">Add an image</div>') +
                '<p>' + escapeHtml(explanation) + '</p></div>';
        }).join('');
        preview.hidden = false;
    });

    if (webProjForm && typeof getWebsiteProjects === 'function') {
        webProjForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var title = document.getElementById('webProjectTitle').value;
            var slug = document.getElementById('webProjectSlug').value;
            var category = document.getElementById('webProjectCategory').value;
            var categorySecondary = document.getElementById('webProjectCategorySecondary') ? document.getElementById('webProjectCategorySecondary').value : '';
            var description = document.getElementById('webProjectDescription').value;
            var location = document.getElementById('webProjectLocation') ? document.getElementById('webProjectLocation').value.trim() : '';
            var projectCost = document.getElementById('webProjectCost') ? document.getElementById('webProjectCost').value.trim() : '';
            var area = document.getElementById('webProjectArea') ? document.getElementById('webProjectArea').value.trim() : '';
            var completionDate = document.getElementById('webProjectCompletionDate') ? document.getElementById('webProjectCompletionDate').value.trim() : '';
            var isPublished = !document.getElementById('webProjectIsPublished') || document.getElementById('webProjectIsPublished').checked;

            if (!title || !title.trim()) {
                alert('Project title is required');
                return;
            }
            if (!category || !category.trim()) {
                alert('Project category is required');
                return;
            }

            var metricCost = document.getElementById('webProjectMetricCost') ? parseInt(document.getElementById('webProjectMetricCost').value) || null : null;
            var metricSustainability = document.getElementById('webProjectMetricSustainability') ? parseInt(document.getElementById('webProjectMetricSustainability').value) || null : null;
            var metricInnovation = document.getElementById('webProjectMetricInnovation') ? parseInt(document.getElementById('webProjectMetricInnovation').value) || null : null;

            var asDesignedInput = document.getElementById('webProjectAsDesignedImages');
            var asBuiltInput = document.getElementById('webProjectAsBuiltImages');
            var asDesignedFiles = asDesignedInput && asDesignedInput.files ? Array.prototype.slice.call(asDesignedInput.files) : [];
            var asBuiltFiles = asBuiltInput && asBuiltInput.files ? Array.prototype.slice.call(asBuiltInput.files) : [];
            var showcaseRows = showcaseContainer ? Array.prototype.slice.call(showcaseContainer.querySelectorAll('[data-showcase-item]')) : [];
            var showcaseFiles = showcaseRows.map(function (row) {
                var input = row.querySelector('[data-showcase-file]');
                return input && input.files ? input.files[0] || null : null;
            });
            var showcaseSections = showcaseRows.map(function (row, index) {
                return {
                    image: row.querySelector('[data-showcase-url]').value.trim(),
                    explanation: row.querySelector('[data-showcase-explanation]').value.trim(),
                    fileIndex: showcaseFiles[index] ? index : -1
                };
            });
            var galleryInput = document.getElementById('webProjectGalleryImages');
            var galleryFiles = galleryInput && galleryInput.files ? Array.prototype.slice.call(galleryInput.files) : [];
            var maxSize = 50 * 1024 * 1024;
            var allNewFiles = asDesignedFiles.concat(asBuiltFiles, showcaseFiles.filter(Boolean), galleryFiles);

            for (var i = 0; i < allNewFiles.length; i++) {
                if (allNewFiles[i].size > maxSize) {
                    alert('Image "' + allNewFiles[i].name + '" is too large (max 50MB per image).');
                    return;
                }
            }
            if (showcaseSections.some(function (section) { return !section.image && section.fileIndex < 0; })) {
                alert('Each showcase section needs an image URL or an uploaded image.');
                return;
            }

            var editIdField = document.getElementById('webProjectEditId');
            var editId = editIdField ? editIdField.value : null;
            var modalTitle = webProjModal.querySelector('h2');
            var savedDesigned = (webProjectImageEditState.designed || []).slice();
            var savedBuilt = (webProjectImageEditState.built || []).slice();
            if (!asDesignedFiles.length && !asBuiltFiles.length && !savedDesigned.length && !savedBuilt.length &&
                !showcaseSections.length && !webProjectGalleryEditState.length && !galleryFiles.length) {
                alert('Please add at least one image to the legacy gallery, showcase, or project gallery.');
                return;
            }

            function uploadFilesToCloudinary(fileList) {
                if (!fileList.length) return Promise.resolve([]);
                var token = sessionStorage.getItem('authToken');
                var promises = fileList.map(function (file) {
                    return new Promise(function (resolve, reject) {
                        var formData = new FormData();
                        formData.append('image', file);
                        fetch((window.API_BASE || '') + '/api/upload-image', {
                            method: 'POST',
                            headers: { 'Authorization': 'Bearer ' + token },
                            body: formData
                        }).then(function (r) {
                            return r.json().then(function (data) {
                                if (!r.ok) throw new Error(data.details || data.error || ('Upload failed: ' + r.status));
                                return data;
                            });
                        }).then(function (data) {
                            resolve(data.url);
                        }).catch(reject);
                    });
                });
                return Promise.all(promises);
            }

            function saveWebProj(newDesignedUrls, newBuiltUrls, newShowcaseUrls, newGalleryUrls) {
                var list = getWebsiteProjects().slice();
                var projectSlug = slug || String(title || 'project').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
                var finalDesigned = savedDesigned.concat(newDesignedUrls || []);
                var finalBuilt = savedBuilt.concat(newBuiltUrls || []);
                var finalShowcaseSections = showcaseSections.map(function (section) {
                    return {
                        image: section.fileIndex >= 0 ? newShowcaseUrls[section.fileIndex] : section.image,
                        explanation: section.explanation
                    };
                });
                var finalGalleryImages = webProjectGalleryEditState.concat(newGalleryUrls || []);
                var featuredImage = finalDesigned[0] || finalBuilt[0] ||
                    (finalShowcaseSections[0] && finalShowcaseSections[0].image) ||
                    finalGalleryImages[0] || '';

                var newProject = {
                    id: editId ? editId : Date.now(),
                    slug: projectSlug,
                    title: title,
                    category: category,
                    categorySecondary: categorySecondary || '',
                    asDesignedImages: finalDesigned,
                    asBuiltImages: finalBuilt,
                    projectImages: finalDesigned.length ? finalDesigned : finalBuilt,
                    image: featuredImage,
                    description: description,
                    location: location,
                    projectCost: projectCost,
                    area: area,
                    completionDate: completionDate,
                    isPublished: isPublished,
                    showcaseSections: finalShowcaseSections,
                    galleryImages: finalGalleryImages,
                    metrics: {
                        costEfficiency: metricCost,
                        sustainability: metricSustainability,
                        innovation: metricInnovation
                    }
                };

                if (editId) {
                    var index = list.findIndex(function (p) { return String(p.id) === String(editId); });
                    if (index !== -1) {
                        list[index] = Object.assign({}, list[index], newProject);
                    }
                } else {
                    list.push(newProject);
                }

                var token = sessionStorage.getItem('authToken');
                fetch((window.API_BASE || '') + '/api/admin/projects', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify(list)
                }).then(function (response) {
                    return response.json().then(function (data) {
                        if (response.ok) {
                            loadWebsiteProjects(true).then(function () {
                                webProjForm.reset();
                                if (editIdField) editIdField.value = '';
                                resetWebProjectImageEditState([], []);
                                renderWebProjectSavedImageGalleries();
                                renderWebProjectShowcaseSections([]);
                                webProjectGalleryEditState = [];
                                renderWebProjectGalleryImages();
                                if (galleryPendingPreview) galleryPendingPreview.innerHTML = '';
                                if (modalTitle) modalTitle.textContent = 'Add Website Project';
                                webProjModal.classList.remove('open');
                                renderAdminWebsiteProjects();
                                alert('Website project saved successfully!');
                            }).catch(function (err) { alert('Project was saved, but the admin list could not be refreshed: ' + err.message); });
                        } else {
                            alert('Failed to save project to server: ' + (data.details || data.error || 'Unknown error'));
                        }
                    });
                }).catch(function (err) {
                    alert('Network error saving project: ' + err.message);
                });
            }

            Promise.all([
                uploadFilesToCloudinary(asDesignedFiles),
                uploadFilesToCloudinary(asBuiltFiles),
                uploadFilesToCloudinary(showcaseFiles.filter(Boolean)),
                uploadFilesToCloudinary(galleryFiles)
            ]).then(function (results) {
                var showcaseUrls = [];
                var urlCursor = 0;
                showcaseFiles.forEach(function (file, index) {
                    if (file) showcaseUrls[index] = results[2][urlCursor++];
                });
                saveWebProj(results[0], results[1], showcaseUrls, results[3]);
            }).catch(function (err) {
                alert('Image upload failed: ' + err.message);
            });
        });
    }

    if (webServForm && typeof getWebsiteServices === 'function') {
        webServForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var title = document.getElementById('webServiceTitle').value;
            var category = document.getElementById('webServiceCategory').value;
            var description = document.getElementById('webServiceDescription').value;
            var fileInput = document.getElementById('webServiceImage');
            var file = fileInput && fileInput.files[0];
            function saveWebServ(image) {
                var list = getWebsiteServices().slice();
                list.push({ id: Date.now(), title: title, category: category, image: image, description: description });
                setWebsiteServices(list).then(function () { webServForm.reset(); webServModal.classList.remove('open'); }).catch(function () { alert('Could not save service.'); });
            }
            if (file) { var reader = new FileReader(); reader.onload = function () { saveWebServ(reader.result); }; reader.readAsDataURL(file); }
            else { saveWebServ('https://via.placeholder.com/400x300?text=' + encodeURIComponent(title)); }
        });
    }

    // Blog post modal
    var addBlogBtn = document.getElementById('adminAddBlogPostBtn');
    var blogModal = document.getElementById('adminBlogPostModal');
    var blogForm = document.getElementById('adminBlogPostForm');
    if (addBlogBtn && blogModal) addBlogBtn.addEventListener('click', function () {
        if (blogForm) blogForm.reset();
        var dateEl = document.getElementById('blogPostDate');
        if (dateEl && !dateEl.value) dateEl.value = new Date().toISOString().slice(0, 10);
        blogModal.classList.add('open');
    });
    document.querySelectorAll('[data-close="adminBlogPostModal"]').forEach(function (el) { el.addEventListener('click', function () { if (blogModal) blogModal.classList.remove('open'); }); });
    if (blogModal) blogModal.addEventListener('click', function (e) { if (e.target === blogModal) blogModal.classList.remove('open'); });
    if (blogForm && typeof getWebsiteBlogPosts === 'function') {
        blogForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var title = document.getElementById('blogPostTitle').value;
            var date = document.getElementById('blogPostDate').value;
            var author = document.getElementById('blogPostAuthor').value;
            var excerpt = document.getElementById('blogPostExcerpt').value;
            var fileInput = document.getElementById('blogPostImage');
            var file = fileInput && fileInput.files[0];
            var editIdField = document.getElementById('blogPostEditId');
            var editId = editIdField ? editIdField.value : null;
            var modalTitle = blogModal.querySelector('h2');
            
            function savePost(image) {
                var posts = getWebsiteBlogPosts().slice();
                
                if (editId) {
                    // Edit existing post
                    var index = posts.findIndex(function (p) { return String(p.id) === String(editId); });
                    if (index !== -1) {
                        posts[index] = { 
                            id: posts[index].id, 
                            title: title, 
                            date: date, 
                            author: author || posts[index].author || '',
                            excerpt: excerpt, 
                            image: image || posts[index].image 
                        };
                    }
                } else {
                    // Create new post
                    posts.push({ id: Date.now(), title: title, date: date, author: author || '', excerpt: excerpt, image: image });
                }
                
                setWebsiteBlogPosts(posts).then(function () { 
                    blogForm.reset(); 
                    if (editIdField) editIdField.value = '';
                    if (modalTitle) modalTitle.textContent = 'Add Blog Post';
                    blogModal.classList.remove('open'); 
                }).catch(function () { alert('Could not save post.'); });
            }
            
            if (file) { 
                var reader = new FileReader(); 
                reader.onload = function () { savePost(reader.result); }; 
                reader.readAsDataURL(file); 
            } else if (editId) {
                // Keep existing image if editing and no new file
                var posts = getWebsiteBlogPosts();
                var existing = posts.find(function (p) { return String(p.id) === String(editId); });
                savePost(existing ? existing.image : 'https://via.placeholder.com/400x300?text=' + encodeURIComponent(title));
            } else {
                savePost('https://via.placeholder.com/400x300?text=' + encodeURIComponent(title));
            }
        });
    }

    // Vlog modal
    var addVlogBtn = document.getElementById('adminAddVlogBtn');
    var vlogModal = document.getElementById('adminVlogModal');
    var vlogForm = document.getElementById('adminVlogForm');
    if (addVlogBtn && vlogModal) addVlogBtn.addEventListener('click', function () {
        if (vlogForm) vlogForm.reset();
        vlogModal.classList.add('open');
    });
    document.querySelectorAll('[data-close="adminVlogModal"]').forEach(function (el) { el.addEventListener('click', function () { if (vlogModal) vlogModal.classList.remove('open'); }); });
    if (vlogModal) vlogModal.addEventListener('click', function (e) { if (e.target === vlogModal) vlogModal.classList.remove('open'); });
    if (vlogForm) {
        vlogForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var title = document.getElementById('vlogTitle').value;
            var youtubeUrl = document.getElementById('vlogYoutubeUrl').value;
            var category = document.getElementById('vlogCategory').value;
            var description = document.getElementById('vlogDescription').value;
            var fileInput = document.getElementById('vlogThumbnail');
            var file = fileInput && fileInput.files[0];
            var editIdField = document.getElementById('vlogEditId');
            var editId = editIdField ? editIdField.value : null;
            var modalTitle = vlogModal.querySelector('h2');

            function saveVlog(thumbnail) {
                fetch((window.API_BASE || '') + '/api/vlogs')
                    .then(function(r) { return r.json(); })
                    .then(function(vlogs) {
                        if (editId) {
                            // Edit existing vlog
                            var index = vlogs.findIndex(function(v) { return String(v._id) === String(editId); });
                            if (index !== -1) {
                                vlogs[index] = Object.assign({}, vlogs[index], { title: title, youtubeUrl: youtubeUrl, category: category, description: description, thumbnail: thumbnail });
                            }
                        } else {
                            // Create new vlog
                            vlogs.push({ title: title, youtubeUrl: youtubeUrl, category: category, description: description, thumbnail: thumbnail });
                        }

                        var token = sessionStorage.getItem('authToken');
                        return fetch((window.API_BASE || '') + '/api/admin/vlogs', {
                            method: 'PUT',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': 'Bearer ' + token
                            },
                            body: JSON.stringify(vlogs)
                        });
                    })
                    .then(function(response) {
                        if (response.ok) {
                            vlogForm.reset();
                            if (editIdField) editIdField.value = '';
                            if (modalTitle) modalTitle.textContent = 'Add VLog';
                            vlogModal.classList.remove('open');
                            renderAdminVlogs();
                        } else {
                            alert('Could not save vlog.');
                        }
                    })
                    .catch(function() { alert('Could not save vlog.'); });
            }

            if (file) {
                var reader = new FileReader();
                reader.onload = function() { saveVlog(reader.result); };
                reader.readAsDataURL(file);
            } else if (editId) {
                // Keep existing thumbnail if editing and no new file
                fetch((window.API_BASE || '') + '/api/vlogs')
                    .then(function(r) { return r.json(); })
                    .then(function(vlogs) {
                        var existing = vlogs.find(function(v) { return String(v._id) === String(editId); });
                        saveVlog(existing ? existing.thumbnail : '');
                    });
            } else {
                saveVlog('');
            }
        });
    }

    // Carousel modal
    var addCarouselBtn = document.getElementById('adminAddCarouselBtn');
    var carouselModal = document.getElementById('adminCarouselModal');
    var carouselForm = document.getElementById('adminCarouselForm');
    if (addCarouselBtn && carouselModal) addCarouselBtn.addEventListener('click', function () {
        if (carouselForm) carouselForm.reset();
        document.getElementById('carouselImageUrl').value = '';
        document.getElementById('carouselImagePreview').style.display = 'none';
        carouselModal.classList.add('open');
    });
    document.querySelectorAll('[data-close="adminCarouselModal"]').forEach(function (el) { el.addEventListener('click', function () { if (carouselModal) carouselModal.classList.remove('open'); }); });
    if (carouselModal) carouselModal.addEventListener('click', function (e) { if (e.target === carouselModal) carouselModal.classList.remove('open'); });

    // Carousel image file preview
    var carouselImageFileInput = document.getElementById('carouselImageFile');
    if (carouselImageFileInput) {
        carouselImageFileInput.addEventListener('change', function(e) {
            var file = e.target.files[0];
            if (file) {
                var reader = new FileReader();
                reader.onload = function(e) {
                    document.getElementById('carouselImagePreviewImg').src = e.target.result;
                    document.getElementById('carouselImagePreview').style.display = 'block';
                };
                reader.readAsDataURL(file);
            }
        });
    }

    // Carousel image URL preview
    var carouselImageUrlInput = document.getElementById('carouselImage');
    if (carouselImageUrlInput) {
        carouselImageUrlInput.addEventListener('input', function(e) {
            var url = e.target.value.trim();
            if (url) {
                document.getElementById('carouselImagePreviewImg').src = url;
                document.getElementById('carouselImagePreview').style.display = 'block';
            } else {
                document.getElementById('carouselImagePreview').style.display = 'none';
            }
        });
    }
    if (carouselForm) {
        carouselForm.addEventListener('submit', async function (e) {
            e.preventDefault();
            var imageFile = document.getElementById('carouselImageFile').files[0];
            var imageUrlInput = document.getElementById('carouselImage').value.trim();
            var existingImageUrl = document.getElementById('carouselImageUrl').value;
            var category = document.getElementById('carouselCategory').value;
            var title = document.getElementById('carouselTitle').value;
            var description = document.getElementById('carouselDescription').value;
            var projectId = document.getElementById('carouselProjectId').value;
            var sortOrder = parseInt(document.getElementById('carouselSortOrder').value) || 0;
            var isActive = document.getElementById('carouselIsActive').checked;
            var editIdField = document.getElementById('carouselEditId');
            var editId = editIdField ? editIdField.value : null;
            var modalTitle = carouselModal.querySelector('h2');
            var token = sessionStorage.getItem('authToken');

            var data = {
                category: category,
                title: title,
                description: description,
                projectId: projectId || null,
                sortOrder: sortOrder,
                isActive: isActive
            };

            try {
                // Priority: URL input > file upload > existing image
                if (imageUrlInput) {
                    data.image = imageUrlInput;
                } else if (imageFile) {
                    var formData = new FormData();
                    formData.append('image', imageFile);

                    var uploadResponse = await fetch(window.API_BASE + '/api/upload-image', {
                        method: 'POST',
                        headers: {
                            'Authorization': 'Bearer ' + token
                        },
                        body: formData
                    });

                    if (!uploadResponse.ok) {
                        var uploadError = await uploadResponse.json();
                        var errorMsg = uploadError.error || 'Failed to upload image';
                        var errorDetails = uploadError.details ? '\n\nDetails: ' + uploadError.details : '';
                        var suggestion = '\n\nTip: You can paste an image URL directly in the "Image URL" field below the file upload instead.';
                        throw new Error(errorMsg + errorDetails + suggestion);
                    }

                    var uploadResult = await uploadResponse.json();
                    data.image = uploadResult.url;
                } else if (existingImageUrl) {
                    data.image = existingImageUrl;
                }

                var url = editId ? (window.API_BASE || '') + '/api/admin/hero-carousel/' + editId : (window.API_BASE || '') + '/api/admin/hero-carousel';
                var method = editId ? 'PUT' : 'POST';

                var response = await fetch(url, {
                    method: method,
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify(data)
                });

                if (response.ok) {
                    carouselForm.reset();
                    if (editIdField) editIdField.value = '';
                    if (modalTitle) modalTitle.textContent = 'Add Carousel Image';
                    carouselModal.classList.remove('open');
                    document.getElementById('carouselImagePreview').style.display = 'none';
                    renderAdminCarousel();
                } else {
                    alert('Could not save carousel image.');
                }
            } catch (error) {
                console.error('Error saving carousel image:', error);
                alert('Could not save carousel image: ' + error.message);
            }
        });
    }

    var lastLoginEl = document.getElementById('adminLastLogin');
    if (lastLoginEl) {
        var cu = JSON.parse(sessionStorage.getItem('currentUser') || '{}');
        lastLoginEl.textContent = cu && cu.loginTime ? new Date(cu.loginTime).toLocaleString() : '\u2014';
    }

    var admSet = getStored('adminSettings', {});
    var dueDaysEl = document.getElementById('settingInvoiceDueDays');
    var emailNotifEl = document.getElementById('settingEmailNotifications');
    var remindersEl = document.getElementById('settingInvoiceReminders');
    if (dueDaysEl && admSet.invoiceDueDays) dueDaysEl.value = admSet.invoiceDueDays;
    if (emailNotifEl) emailNotifEl.checked = admSet.emailNotif === '1' || admSet.emailNotif === true;
    if (remindersEl) remindersEl.checked = admSet.invoiceReminders === '1' || admSet.invoiceReminders === true;
    var settingsSaveBtn = document.getElementById('adminSettingsSave');
    if (settingsSaveBtn) {
        settingsSaveBtn.addEventListener('click', function () {
            var s = getStored('adminSettings', {});
            var dd = document.getElementById('settingInvoiceDueDays');
            var en = document.getElementById('settingEmailNotifications');
            var re = document.getElementById('settingInvoiceReminders');
            if (dd) s.invoiceDueDays = dd.value;
            if (en) s.emailNotif = en.checked ? '1' : '0';
            if (re) s.invoiceReminders = re.checked ? '1' : '0';
            setStored('adminSettings', s);
            alert('Settings saved.');
            settingsSaveBtn.disabled = true;
            setTimeout(function () { settingsSaveBtn.disabled = false; }, 1000);
        });
    }

    // Statistics form handler
    var statisticsForm = document.getElementById('adminStatisticsForm');
    if (statisticsForm) {
        fetch(window.API_BASE + '/api/statistics')
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (data) {
                    var projectsDoneEl = document.getElementById('statProjectsDone');
                    var happyClientsEl = document.getElementById('statHappyClients');
                    var yearsExperienceEl = document.getElementById('statYearsExperience');
                    var teamMembersEl = document.getElementById('statTeamMembers');
                    if (projectsDoneEl) projectsDoneEl.value = data.projectsDone || 150;
                    if (happyClientsEl) happyClientsEl.value = data.happyClients || 80;
                    if (yearsExperienceEl) yearsExperienceEl.value = data.yearsExperience || 15;
                    if (teamMembersEl) teamMembersEl.value = data.teamMembers || 25;
                }
            })
            .catch(function (err) { console.error('Failed to load statistics:', err); });

        statisticsForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var projectsDone = document.getElementById('statProjectsDone').value;
            var happyClients = document.getElementById('statHappyClients').value;
            var yearsExperience = document.getElementById('statYearsExperience').value;
            var teamMembers = document.getElementById('statTeamMembers').value;
            var token = sessionStorage.getItem('authToken');

            fetch(window.API_BASE + '/api/admin/statistics', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
                body: JSON.stringify({
                    projectsDone: parseInt(projectsDone),
                    happyClients: parseInt(happyClients),
                    yearsExperience: parseInt(yearsExperience),
                    teamMembers: parseInt(teamMembers)
                })
            })
                .then(function (r) {
                    if (r.ok) {
                        alert('Statistics saved successfully.');
                        statisticsForm.reset();
                    } else {
                        throw new Error('Failed to save statistics');
                    }
                })
                .catch(function (err) {
                    console.error(err);
                    alert('Failed to save statistics. Please try again.');
                });
        });
    }

    setupAboutPageContentAdmin();
    setupCommunicationHub();
}

// ===== COMMUNICATION HUB =====

function setupCommunicationHub() {
    var newMessageBtn = document.getElementById('adminNewMessageBtn');
    var messageModal = document.getElementById('adminNewMessageModal');
    var messageForm = document.getElementById('adminNewMessageForm');
    var communicationTableBody = document.getElementById('adminCommunicationTableBody');
    if (newMessageBtn && messageModal) {
        newMessageBtn.addEventListener('click', function () { if (messageForm) messageForm.reset(); messageModal.classList.add('open'); });
    }
    document.querySelectorAll('[data-close="adminNewMessageModal"]').forEach(function (el) { el.addEventListener('click', function () { messageModal.classList.remove('open'); }); });
    if (messageModal) messageModal.addEventListener('click', function (e) { if (e.target === messageModal) messageModal.classList.remove('open'); });
    if (messageForm) {
        messageForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var communication = {
                id: Date.now(),
                type: document.getElementById('messageType').value,
                recipients: document.getElementById('messageRecipients').value,
                subject: document.getElementById('messageSubject').value,
                content: document.getElementById('messageContent').value,
                date: new Date().toISOString(), status: 'sent'
            };
            var communications = getStored('adminCommunications', []);
            communications.push(communication);
            setStored('adminCommunications', communications);
            renderCommunications(communicationTableBody, communications);
            messageModal.classList.remove('open');
            messageForm.reset();
        });
    }
    renderCommunications(communicationTableBody, getStored('adminCommunications', []));
}

function renderCommunications(tbody, communications) {
    if (!tbody) return;
    tbody.innerHTML = communications.length ? communications.map(function (comm) {
        return '<tr>' +
            '<td>' + escapeHtml(comm.subject) + '</td>' +
            '<td>' + escapeHtml(comm.participants || comm.recipients || '') + '</td>' +
            '<td><span class="type-' + escapeHtml(comm.type) + '">' + escapeHtml(comm.type) + '</span></td>' +
            '<td>' + new Date(comm.date).toLocaleDateString() + '</td>' +
            '<td><span class="status-' + escapeHtml(comm.status) + '">' + escapeHtml(comm.status) + '</span></td>' +
            '<td>' +
            '<button class="btn-icon" onclick="viewCommunication(' + comm.id + ')"><i class="fas fa-eye"></i></button> ' +
            '<button class="btn-icon" onclick="replyCommunication(' + comm.id + ')"><i class="fas fa-reply"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="6">No communications found</td></tr>';
}

window.viewCommunication = function (id) { alert('View communication functionality would open conversation'); };
window.replyCommunication = function (id) { alert('Reply functionality would open message composer'); };

// ===== TASK MANAGEMENT =====

window.refreshAdminPendingTasksCount = function () {
    var pendingTasksEl = document.getElementById('pendingTasks');
    if (!pendingTasksEl) return;
    var tasks = getStored('adminTasks', []) || [];
    var count = tasks.filter(function (t) {
        var s = String(t.status || 'pending').toLowerCase();
        return s === 'pending' || s === 'in-progress';
    }).length;
    pendingTasksEl.textContent = String(count);
};

function renderAdminTasksTable(filter) {
    var tbody = document.getElementById('adminTasksTableBody');
    if (!tbody) return;
    var f = filter || window._adminTaskFilter || 'all';
    var tasks = getStored('adminTasks', []) || [];
    var filtered = f === 'all' ? tasks : tasks.filter(function (t) {
        return String(t.status || 'pending').toLowerCase() === f;
    });
    tbody.innerHTML = filtered.length ? filtered.map(function (task) {
        var tid = escapeAttr(String(task.id));
        var st = String(task.status || 'pending').toLowerCase();
        return '<tr>' +
            '<td><strong>' + escapeHtml(task.title || '') + '</strong>' +
            (task.description ? '<br><span style="font-size:12px;color:#64748b;">' + escapeHtml(task.description) + '</span>' : '') +
            '</td>' +
            '<td>' + escapeHtml(task.assigneeName || task.assignee || '-') + '</td>' +
            '<td>' + escapeHtml(task.projectName || getProjectName(task.project) || '-') + '</td>' +
            '<td><span class="priority-' + escapeHtml(task.priority || 'medium') + '">' + escapeHtml(task.priority || 'medium') + '</span></td>' +
            '<td>' + (task.dueDate ? new Date(task.dueDate).toLocaleDateString() : '-') + '</td>' +
            '<td><span class="status-badge status-' + escapeHtml(st) + '">' + escapeHtml(st) + '</span></td>' +
            '<td>' +
            (st !== 'completed' ? '<button type="button" class="btn-icon" title="Mark complete" onclick="completeAdminTask(\'' + tid + '\')"><i class="fas fa-check"></i></button> ' : '') +
            '<button type="button" class="btn-icon" title="Delete" onclick="deleteAdminTask(\'' + tid + '\')"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="7">No tasks found. Click "Add Task" to create one.</td></tr>';
}

window.completeAdminTask = function (taskId) {
    var tasks = getStored('adminTasks', []) || [];
    tasks = tasks.map(function (t) {
        if (String(t.id) === String(taskId)) t.status = 'completed';
        return t;
    });
    setStored('adminTasks', tasks);
    renderAdminTasksTable();
    window.refreshAdminPendingTasksCount();
};

window.deleteAdminTask = function (taskId) {
    if (!confirm('Delete this task?')) return;
    var tasks = (getStored('adminTasks', []) || []).filter(function (t) { return String(t.id) !== String(taskId); });
    setStored('adminTasks', tasks);
    renderAdminTasksTable();
    window.refreshAdminPendingTasksCount();
};

function populateTaskAssigneeDropdown() {
    var select = document.getElementById('taskAssignee');
    if (!select) return;
    var selected = select.value;
    var users = (__portalCache.portalUsers || []).filter(function (u) {
        var role = String(u.role || '').toLowerCase();
        return role === 'employee' || role === 'foreman' || role === 'admin';
    });
    select.innerHTML = '<option value="">Select team member</option>';
    users.forEach(function (u) {
        var opt = document.createElement('option');
        opt.value = String(u._id || u.id || u.email || '');
        opt.textContent = (u.name || u.email || 'User') + (u.role ? ' (' + u.role + ')' : '');
        opt.setAttribute('data-name', u.name || u.email || '');
        opt.setAttribute('data-email', u.email || '');
        opt.setAttribute('data-role', u.role || '');
        select.appendChild(opt);
    });
    if (selected) select.value = selected;
}

function setupTaskManagement() {
    var addTaskBtn = document.getElementById('adminAddTaskBtn');
    var taskModal = document.getElementById('adminAddTaskModal');
    var taskForm = document.getElementById('adminAddTaskForm');
    if (!addTaskBtn && !taskModal) return;

    if (addTaskBtn && taskModal) {
        addTaskBtn.addEventListener('click', function () {
            if (taskForm) taskForm.reset();
            populateTaskAssigneeDropdown();
            window.populateProjectDropdown('taskProject');
            taskModal.classList.add('open');
        });
    }
    document.querySelectorAll('[data-close="adminAddTaskModal"]').forEach(function (el) {
        el.addEventListener('click', function () { if (taskModal) taskModal.classList.remove('open'); });
    });
    if (taskModal) {
        taskModal.addEventListener('click', function (e) {
            if (e.target === taskModal) taskModal.classList.remove('open');
        });
    }

    var filterBtns = document.querySelectorAll('#admin-tasks .task-filters .filter-btn');
    filterBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
            filterBtns.forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
            window._adminTaskFilter = btn.getAttribute('data-filter') || 'all';
            renderAdminTasksTable(window._adminTaskFilter);
        });
    });

    if (taskForm) {
        taskForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var title = (document.getElementById('taskTitle') || {}).value;
            if (!title || !String(title).trim()) {
                alert('Please enter a task title.');
                return;
            }
            var assigneeSelect = document.getElementById('taskAssignee');
            var projectSelect = document.getElementById('taskProject');
            var assigneeOpt = assigneeSelect && assigneeSelect.options[assigneeSelect.selectedIndex];
            var projectOpt = projectSelect && projectSelect.options[projectSelect.selectedIndex];
            var assigneeId = assigneeSelect ? assigneeSelect.value : '';
            var projectId = projectSelect ? projectSelect.value : '';
            var projectName = projectOpt && projectOpt.value
                ? (projectOpt.getAttribute('data-name') || projectOpt.textContent)
                : '';
            var users = __portalCache.portalUsers || [];
            var assigneeUser = users.find(function (u) {
                return String(u._id || u.id) === String(assigneeId) ||
                    String(u.email || '').toLowerCase() === String(assigneeId).toLowerCase();
            });
            var assigneeEmail = assigneeUser ? (assigneeUser.email || '') : '';
            var assigneeRole = assigneeUser ? String(assigneeUser.role || '').toLowerCase() : '';
            var task = {
                id: Date.now(),
                title: String(title).trim(),
                description: (document.getElementById('taskDescription') || {}).value || '',
                assignee: assigneeId,
                assigneeId: assigneeId,
                assigneeName: assigneeOpt ? (assigneeOpt.getAttribute('data-name') || assigneeOpt.textContent) : '',
                assigneeEmail: assigneeEmail,
                employeeEmail: assigneeEmail,
                project: projectId,
                projectId: projectId,
                projectName: projectName,
                priority: (document.getElementById('taskPriority') || {}).value || 'medium',
                dueDate: (document.getElementById('taskDueDate') || {}).value || '',
                status: 'pending',
                createdAt: new Date().toISOString()
            };

            function finishSave() {
                var tasks = getStored('adminTasks', []) || [];
                tasks.unshift(task);
                setStored('adminTasks', tasks);
                if (assigneeEmail && projectName) {
                    var assignments = getStored('assignments', []);
                    var row = {
                        project: projectName,
                        employeeEmail: assigneeEmail,
                        due: task.dueDate || '',
                        deadline: task.dueDate || '',
                        notes: task.title + (task.description ? ' — ' + task.description : ''),
                        projectId: projectId
                    };
                    var idx = assignments.findIndex(function (a) {
                        return String(a.project) === String(projectName) &&
                            String(a.employeeEmail || '').toLowerCase() === assigneeEmail.toLowerCase();
                    });
                    if (idx >= 0) assignments[idx] = Object.assign({}, assignments[idx], row);
                    else assignments.push(row);
                    setStored('assignments', assignments);
                }
                taskModal.classList.remove('open');
                taskForm.reset();
                renderAdminTasksTable();
                window.refreshAdminPendingTasksCount();
                if (typeof renderAdminProjectsTable === 'function') renderAdminProjectsTable();
                alert(assigneeRole === 'employee' && projectId
                    ? 'Task added and project assigned to the employee portal.'
                    : 'Task added successfully.');
            }

            // Employees: also attach to EnhancedProject so Projects tab fills in
            if (assigneeRole === 'employee' && projectId && (assigneeId || assigneeEmail)) {
                window.assignEmployeeToProjectApi(projectId, {
                    employeeId: assigneeId,
                    employeeEmail: assigneeEmail,
                    duties: task.title + (task.description ? ': ' + task.description : '')
                }).then(function () {
                    finishSave();
                }).catch(function (err) {
                    alert('Task saved locally, but project assign failed: ' + (err.message || 'error') +
                        '\nFix: use Assignments or the project Assign Employee button.');
                    finishSave();
                });
            } else {
                finishSave();
            }
        });
    }

    window._adminTaskFilter = 'all';
    renderAdminTasksTable('all');
    window.refreshAdminPendingTasksCount();
}

// ===== SITE MANAGEMENT =====

function setupSiteManagement() {
    var addSiteVisitBtn = document.getElementById('adminAddSiteVisitBtn');
    var siteModal = document.getElementById('adminAddSiteVisitModal');
    var siteForm = document.getElementById('adminAddSiteVisitForm');
    var siteTableBody = document.getElementById('adminSiteManagementTableBody');
    if (addSiteVisitBtn && siteModal) {
        addSiteVisitBtn.addEventListener('click', function () { if (siteForm) siteForm.reset(); window.populateProjectDropdown('siteVisitProject'); siteModal.classList.add('open'); });
    }
    document.querySelectorAll('[data-close="adminAddSiteVisitModal"]').forEach(function (el) { el.addEventListener('click', function () { siteModal.classList.remove('open'); }); });
    if (siteModal) siteModal.addEventListener('click', function (e) { if (e.target === siteModal) siteModal.classList.remove('open'); });
    if (siteForm) {
        siteForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var siteVisit = {
                id: Date.now(),
                name: document.getElementById('siteVisitName').value,
                project: document.getElementById('siteVisitProject').value,
                visitDate: document.getElementById('siteVisitDate').value,
                visitType: document.getElementById('siteVisitType').value,
                progress: parseInt(document.getElementById('siteVisitProgress').value),
                issues: parseInt(document.getElementById('siteVisitIssues').value),
                nextVisit: document.getElementById('siteVisitNextDate').value,
                notes: document.getElementById('siteVisitNotes').value,
                lastVisit: new Date().toISOString()
            };
            var sites = getStored('adminSites', []);
            sites.push(siteVisit);
            setStored('adminSites', sites);
            renderSites(siteTableBody, sites);
            siteModal.classList.remove('open');
            siteForm.reset();
        });
    }
    renderSites(siteTableBody, getStored('adminSites', []));
}

function renderSites(tbody, sites) {
    if (!tbody) return;
    tbody.innerHTML = sites.length ? sites.map(function (site) {
        return '<tr>' +
            '<td>' + escapeHtml(site.name) + '</td>' +
            '<td>' + escapeHtml(getProjectName(site.project)) + '</td>' +
            '<td>' + new Date(site.lastVisit).toLocaleDateString() + '</td>' +
            '<td><div class="progress-bar"><div class="progress-fill" style="width:' + site.progress + '%"></div><span>' + site.progress + '%</span></div></td>' +
            '<td><span class="issues-' + site.issues + '">' + site.issues + ' issues</span></td>' +
            '<td>' + (site.nextVisit ? new Date(site.nextVisit).toLocaleDateString() : 'Not scheduled') + '</td>' +
            '<td>' +
            '<button class="btn-icon" onclick="viewSite(' + site.id + ')"><i class="fas fa-eye"></i></button> ' +
            '<button class="btn-icon" onclick="editSite(' + site.id + ')"><i class="fas fa-edit"></i></button> ' +
            '<button class="btn-icon" onclick="deleteSite(' + site.id + ')"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="7">No sites found</td></tr>';
}

window.viewSite = function (siteId) {
    var sites = getStored('adminSites', []);
    var site = sites.find(function (s) { return s.id === siteId; });
    if (site) alert('Site: ' + site.name + '\nProject: ' + getProjectName(site.project) + '\nProgress: ' + site.progress + '%\nIssues: ' + site.issues + '\nNotes: ' + (site.notes || 'No notes'));
};
window.editSite = function (siteId) {
    var sites = getStored('adminSites', []);
    var site = sites.find(function (s) { return s.id === siteId; });
    if (!site) return;
    document.getElementById('siteVisitName').value = site.name;
    document.getElementById('siteVisitType').value = site.visitType;
    document.getElementById('siteVisitProgress').value = site.progress;
    document.getElementById('siteVisitIssues').value = site.issues;
    document.getElementById('siteVisitNotes').value = site.notes || '';
    document.getElementById('siteVisitDate').value = site.visitDate;
    document.getElementById('siteVisitNextDate').value = site.nextVisit || '';
    window.populateProjectDropdown('siteVisitProject').then(function () {
        var sel = document.getElementById('siteVisitProject');
        if (sel) sel.value = site.project;
    });
    document.getElementById('adminAddSiteVisitModal').classList.add('open');
};
window.deleteSite = function (siteId) {
    if (!confirm('Delete this site visit record?')) return;
    var sites = getStored('adminSites', []).filter(function (s) { return s.id !== siteId; });
    setStored('adminSites', sites);
    renderSites(document.getElementById('adminSiteManagementTableBody'), sites);
};

// ===== FINANCIAL MANAGEMENT =====

function setupFinancialManagement() {
    var addFinancialBtn = document.getElementById('adminAddFinancialBtn');
    var exportBtn = document.getElementById('adminExportFinancialBtn');
    var financialModal = document.getElementById('adminFinancialModal');
    var financialForm = document.getElementById('adminFinancialForm');
    var financialTableBody = document.getElementById('adminFinancialTableBody');
    if (addFinancialBtn && financialModal) {
        addFinancialBtn.addEventListener('click', function () {
            if (financialForm) financialForm.reset();
            document.getElementById('adminFinancialModalTitle').textContent = 'Add Financial Entry';
            document.getElementById('financialId').value = '';
            financialModal.classList.add('open');
        });
    }
    if (exportBtn) exportBtn.addEventListener('click', exportFinancialData);
    document.querySelectorAll('[data-close="adminFinancialModal"]').forEach(function (el) { el.addEventListener('click', function () { financialModal.classList.remove('open'); }); });
    if (financialModal) financialModal.addEventListener('click', function (e) { if (e.target === financialModal) financialModal.classList.remove('open'); });
    if (financialForm) {
        financialForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var financialId = document.getElementById('financialId').value;
            var entry = {
                id: financialId || Date.now(),
                type: document.getElementById('financialType').value,
                description: document.getElementById('financialDescription').value,
                client: document.getElementById('financialClient').value,
                amount: parseFloat(document.getElementById('financialAmount').value),
                date: document.getElementById('financialDate').value,
                status: document.getElementById('financialStatus').value,
                category: document.getElementById('financialCategory').value
            };
            var financials = getStored('adminFinancials', []);
            if (financialId) {
                var idx = financials.findIndex(function (f) { return String(f.id) == String(financialId); });
                if (idx !== -1) financials[idx] = entry;
            } else {
                financials.push(entry);
                if (entry.type === 'invoice' && entry.status === 'pending') {
                    var approvals = getStored('adminApprovals', []);
                    approvals.push({ id: Date.now(), document: entry.description, type: 'invoice', project: entry.client, submittedBy: 'Admin', approvalType: 'financial', status: 'pending', submitted: new Date().toISOString(), financialId: entry.id });
                    setStored('adminApprovals', approvals);
                }
            }
            setStored('adminFinancials', financials);
            renderFinancials(financialTableBody, financials);
            updateFinancialSummary();
            financialModal.classList.remove('open');
            financialForm.reset();
        });
    }
    renderFinancials(financialTableBody, getStored('adminFinancials', []));
    updateFinancialSummary();
}

function renderFinancials(tbody, financials) {
    if (!tbody) return;
    tbody.innerHTML = financials.length ? financials.map(function (fin) {
        return '<tr>' +
            '<td><span class="type-' + escapeHtml(fin.type) + '">' + escapeHtml(fin.type) + '</span></td>' +
            '<td>' + escapeHtml(fin.description) + '</td>' +
            '<td>' + escapeHtml(fin.client) + '</td>' +
            '<td>$' + (fin.amount || 0).toLocaleString() + '</td>' +
            '<td>' + new Date(fin.date).toLocaleDateString() + '</td>' +
            '<td><span class="status-' + escapeHtml(fin.status) + '">' + escapeHtml(fin.status) + '</span></td>' +
            '<td>' + escapeHtml(fin.category) + '</td>' +
            '<td>' +
            '<button class="btn-icon" onclick="viewFinancial(' + fin.id + ')"><i class="fas fa-eye"></i></button> ' +
            '<button class="btn-icon" onclick="editFinancial(' + fin.id + ')"><i class="fas fa-edit"></i></button> ' +
            '<button class="btn-icon" onclick="deleteFinancial(' + fin.id + ')"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="8">No financial entries found</td></tr>';
}

function updateFinancialSummary() {
    var financials = getStored('adminFinancials', []);
    var totalRevenue = financials.filter(function (f) { return f.type === 'revenue' && (f.status || '').toLowerCase() === 'paid'; }).reduce(function (sum, f) { return sum + (f.amount || 0); }, 0);
    var pendingInvoices = financials.filter(function (f) { return f.type === 'invoice' && (f.status || '').toLowerCase() === 'pending'; }).reduce(function (sum, f) { return sum + (f.amount || 0); }, 0);
    var totalExpenses = financials.filter(function (f) { return f.type === 'expense'; }).reduce(function (sum, f) { return sum + (f.amount || 0); }, 0);
    var revenueEl = document.getElementById('totalRevenueAmount');
    var pendingEl = document.getElementById('pendingInvoiceAmount');
    var expensesEl = document.getElementById('totalExpenses');
    if (revenueEl) revenueEl.textContent = '$' + totalRevenue.toLocaleString();
    if (pendingEl) pendingEl.textContent = '$' + pendingInvoices.toLocaleString();
    if (expensesEl) expensesEl.textContent = '$' + totalExpenses.toLocaleString();
}

window.viewFinancial = function (finId) {
    var financials = getStored('adminFinancials', []);
    var fin = financials.find(function (f) { return f.id === finId; });
    if (fin) alert('Type: ' + fin.type + '\nDescription: ' + fin.description + '\nClient: ' + fin.client + '\nAmount: $' + fin.amount + '\nStatus: ' + fin.status + '\nCategory: ' + fin.category);
};
window.editFinancial = function (finId) {
    var financials = getStored('adminFinancials', []);
    var fin = financials.find(function (f) { return f.id === finId; });
    if (!fin) return;
    document.getElementById('adminFinancialModalTitle').textContent = 'Edit Financial Entry';
    document.getElementById('financialId').value = fin.id;
    document.getElementById('financialType').value = fin.type;
    document.getElementById('financialDescription').value = fin.description;
    document.getElementById('financialClient').value = fin.client;
    document.getElementById('financialAmount').value = fin.amount;
    document.getElementById('financialDate').value = fin.date;
    document.getElementById('financialStatus').value = fin.status;
    document.getElementById('financialCategory').value = fin.category;
    document.getElementById('adminFinancialModal').classList.add('open');
};
window.deleteFinancial = function (finId) {
    if (!confirm('Delete this financial entry?')) return;
    var financials = getStored('adminFinancials', []).filter(function (f) { return f.id !== finId; });
    setStored('adminFinancials', financials);
    renderFinancials(document.getElementById('adminFinancialTableBody'), financials);
    updateFinancialSummary();
};

function exportFinancialData() {
    var financials = getStored('adminFinancials', []);
    var headers = ['Type','Description','Client','Amount','Date','Status','Category'];
    var csvContent = [headers.join(',')].concat(financials.map(function (fin) {
        return [fin.type, '"' + fin.description + '"', '"' + fin.client + '"', fin.amount, fin.date, fin.status, fin.category].join(',');
    })).join('\n');
    var blob = new Blob([csvContent], { type: 'text/csv' });
    var url = window.URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'financial_data_' + new Date().toISOString().split('T')[0] + '.csv';
    a.click();
    window.URL.revokeObjectURL(url);
}

// ===== MARKETING MANAGEMENT =====

function setupMarketingManagement() {
    var addPortfolioBtn = document.getElementById('adminAddPortfolioBtn');
    var marketingTableBody = document.getElementById('adminMarketingTableBody');
    var portfolioModal = document.getElementById('adminAddPortfolioModal');
    var portfolioForm = document.getElementById('adminAddPortfolioForm');
    if (addPortfolioBtn && portfolioModal) {
        addPortfolioBtn.addEventListener('click', function () { portfolioModal.classList.add('open'); });
    }
    document.querySelectorAll('[data-close="adminAddPortfolioModal"]').forEach(function (el) { el.addEventListener('click', function () { portfolioModal.classList.remove('open'); }); });
    if (portfolioModal) portfolioModal.addEventListener('click', function (e) { if (e.target === portfolioModal) portfolioModal.classList.remove('open'); });
    if (portfolioForm) {
        portfolioForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var portfolioItem = {
                id: Date.now(),
                title: document.getElementById('portfolioTitle').value,
                category: document.getElementById('portfolioCategory').value,
                client: document.getElementById('portfolioClient').value,
                location: document.getElementById('portfolioLocation').value,
                completionDate: document.getElementById('portfolioCompletionDate').value,
                value: document.getElementById('portfolioValue').value,
                description: document.getElementById('portfolioDescription').value,
                features: document.getElementById('portfolioFeatures').value,
                featured: document.getElementById('portfolioFeatured').checked,
                status: document.getElementById('portfolioStatus').value,
                views: Math.floor(Math.random() * 1000) + 100,
                inquiries: Math.floor(Math.random() * 50) + 5,
                createdAt: new Date().toISOString()
            };
            var items = getStored('adminPortfolio', []);
            items.push(portfolioItem);
            setStored('adminPortfolio', items);
            renderPortfolio(marketingTableBody, items);
            portfolioModal.classList.remove('open');
            portfolioForm.reset();
            alert('Portfolio item added successfully!');
        });
    }
    renderPortfolio(marketingTableBody, getStored('adminPortfolio', []));
}

function renderPortfolio(tbody, portfolioItems) {
    if (!tbody) return;
    tbody.innerHTML = portfolioItems.length ? portfolioItems.map(function (item) {
        return '<tr>' +
            '<td>' + escapeHtml(item.title) + '</td>' +
            '<td>' + escapeHtml(item.category) + '</td>' +
            '<td>' + item.views + '</td>' +
            '<td>' + item.inquiries + '</td>' +
            '<td><span class="featured-' + item.featured + '">' + (item.featured ? 'Yes' : 'No') + '</span></td>' +
            '<td>' +
            '<button class="btn-icon" onclick="viewPortfolio(' + item.id + ')"><i class="fas fa-eye"></i></button> ' +
            '<button class="btn-icon" onclick="editPortfolio(' + item.id + ')"><i class="fas fa-edit"></i></button> ' +
            '<button class="btn-icon" onclick="deletePortfolio(' + item.id + ')"><i class="fas fa-trash"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="6">No portfolio items found</td></tr>';
}

window.viewPortfolio = function (id) { alert('View portfolio functionality would open portfolio item'); };
window.editPortfolio = function (id) { alert('Edit portfolio functionality would open portfolio editor'); };
window.deletePortfolio = function (itemId) {
    if (!confirm('Delete this portfolio item?')) return;
    var items = getStored('adminPortfolio', []).filter(function (item) { return item.id !== itemId; });
    setStored('adminPortfolio', items);
    renderPortfolio(document.getElementById('adminMarketingTableBody'), items);
};

// ===== APPROVALS WORKFLOW =====

function setupApprovalsWorkflow() {
    var approvalsTableBody = document.getElementById('adminApprovalsWorkflowTableBody');
    renderApprovals(approvalsTableBody, getStored('adminApprovals', []));
}

function renderApprovals(tbody, approvals) {
    if (!tbody) return;
    tbody.innerHTML = approvals.length ? approvals.map(function (approval) {
        return '<tr>' +
            '<td>' + escapeHtml(approval.document) + '</td>' +
            '<td>' + escapeHtml(approval.type) + '</td>' +
            '<td>' + escapeHtml(approval.project) + '</td>' +
            '<td>' + escapeHtml(approval.submittedBy) + '</td>' +
            '<td>' + escapeHtml(approval.approvalType) + '</td>' +
            '<td><span class="status-' + escapeHtml(approval.status) + '">' + escapeHtml(approval.status) + '</span></td>' +
            '<td>' + new Date(approval.submitted).toLocaleDateString() + '</td>' +
            '<td>' +
            '<button class="btn-icon" onclick="viewApproval(' + approval.id + ')"><i class="fas fa-eye"></i></button> ' +
            '<button class="btn-icon" onclick="approveApproval(' + approval.id + ')"><i class="fas fa-check"></i></button> ' +
            '<button class="btn-icon" onclick="rejectApproval(' + approval.id + ')"><i class="fas fa-times"></i></button>' +
            '</td></tr>';
    }).join('') : '<tr><td colspan="8">No approvals pending</td></tr>';
}

window.viewApproval = function (id) { alert('View approval functionality would open document viewer'); };
window.approveApproval = function (approvalId) {
    if (!confirm('Approve this request?')) return;
    var approvals = getStored('adminApprovals', []);
    var approval = approvals.find(function (a) { return a.id === approvalId; });
    if (approval) { approval.status = 'approved'; setStored('adminApprovals', approvals); renderApprovals(document.getElementById('adminApprovalsWorkflowTableBody'), approvals); }
};
window.rejectApproval = function (approvalId) {
    var reason = prompt('Reason for rejection:');
    if (!reason) return;
    var approvals = getStored('adminApprovals', []);
    var approval = approvals.find(function (a) { return a.id === approvalId; });
    if (approval) { approval.status = 'rejected'; approval.rejectionReason = reason; setStored('adminApprovals', approvals); renderApprovals(document.getElementById('adminApprovalsWorkflowTableBody'), approvals); }
};

// ===== FAQ MANAGEMENT =====

function setupFAQManagement() {
    var addFAQBtn = document.getElementById('adminAddFAQBtn');
    var faqForm = document.getElementById('adminFAQForm');
    var addNewFAQForm = document.getElementById('addNewFAQForm');
    var cancelFAQBtn = document.getElementById('cancelFAQBtn');
    if (addFAQBtn) {
        addFAQBtn.addEventListener('click', function () {
            if (faqForm) faqForm.style.display = faqForm.style.display === 'none' ? 'block' : 'none';
        });
    }
    if (cancelFAQBtn) {
        cancelFAQBtn.addEventListener('click', function () {
            if (faqForm) { faqForm.style.display = 'none'; if (addNewFAQForm) addNewFAQForm.reset(); }
            var editId = document.getElementById('editFAQId');
            if (editId) editId.value = '';
            var formTitle = document.getElementById('faqFormTitle');
            if (formTitle) formTitle.innerHTML = '<i class="fas fa-plus-circle"></i> Add New FAQ';
            var submitBtn = document.getElementById('submitFAQBtn');
            if (submitBtn) submitBtn.innerHTML = '<i class="fas fa-save"></i> <span id="submitFAQText">Add FAQ</span>';
        });
    }
    if (addNewFAQForm) {
        addNewFAQForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var category = document.getElementById('newFAQCategory').value;
            var question = document.getElementById('newFAQQuestion').value;
            var answer = document.getElementById('newFAQAnswer').value;
            if (!category || !question || !answer) { alert('Please fill in all fields'); return; }
            var editId = document.getElementById('editFAQId');
            var isEdit = editId && editId.value;
            var url = isEdit ? '/api/faqs/' + category + '/' + editId.value : '/api/faqs';
            var method = isEdit ? 'PUT' : 'POST';
            apiFetch(url, { method: method, body: JSON.stringify({ category: category, question: question, answer: answer }) })
                .then(function (r) { return r.json().then(function (data) { if (!r.ok) throw data; return data; }); })
                .then(function () {
                    renderAdminFAQs();
                    addNewFAQForm.reset();
                    if (editId) editId.value = '';
                    if (faqForm) faqForm.style.display = 'none';
                    alert(isEdit ? 'FAQ updated successfully!' : 'FAQ added successfully!');
                })
                .catch(function (err) { alert('Error: ' + (err.error || err.message || 'Unknown error')); });
        });
    }
    renderAdminFAQs();
}

function renderAdminFAQs() {
    apiFetch('/api/faqs')
        .then(function (r) { return r.json().then(function (data) { if (!r.ok) throw data; return data; }); })
        .then(function (faqs) {
            var generalFAQs = faqs.general || [];
            var servicesFAQs = faqs.services || [];
            var processFAQs = faqs.process || [];
            updateFAQStatistics(generalFAQs, servicesFAQs, processFAQs);
            [['adminGeneralFAQs', generalFAQs, 'general'], ['adminServicesFAQs', servicesFAQs, 'services'], ['adminProcessFAQs', processFAQs, 'process']].forEach(function (item) {
                var container = document.getElementById(item[0]);
                var list = item[1];
                var cat = item[2];
                if (!container) return;
                container.innerHTML = list.length ? list.map(function (faq) { return createAdminFAQItem(faq, cat); }).join('') :
                    '<div class="faq-empty-state"><i class="fas fa-inbox"></i> No ' + cat + ' FAQs available.</div>';
            });
        })
        .catch(function () {
            ['adminGeneralFAQs','adminServicesFAQs','adminProcessFAQs'].forEach(function (id) {
                var container = document.getElementById(id);
                if (container) container.innerHTML = '<div class="faq-empty-state"><i class="fas fa-exclamation-triangle"></i> Error loading FAQs.</div>';
            });
        });
}

function updateFAQStatistics(generalFAQs, servicesFAQs, processFAQs) {
    var ids = { generalCount: generalFAQs.length, servicesCount: servicesFAQs.length, processCount: processFAQs.length,
        totalGeneralFAQs: generalFAQs.length, totalServicesFAQs: servicesFAQs.length, totalProcessFAQs: processFAQs.length,
        totalAllFAQs: generalFAQs.length + servicesFAQs.length + processFAQs.length };
    Object.keys(ids).forEach(function (id) { var el = document.getElementById(id); if (el) el.textContent = ids[id]; });
}

function createAdminFAQItem(faq, category) {
    return '<div class="faq-item"><div class="faq-item-content"><div class="faq-item-main">' +
        '<div class="faq-item-question">' + escapeHtml(faq.question) + '</div>' +
        '<div class="faq-item-answer">' + escapeHtml(faq.answer) + '</div></div>' +
        '<div class="faq-item-actions">' +
        '<button class="faq-action-btn edit" onclick="editFAQ(\'' + escapeAttr(category) + '\',\'' + escapeAttr(faq.id) + '\')" title="Edit FAQ"><i class="fas fa-edit"></i></button> ' +
        '<button class="faq-action-btn delete" onclick="deleteFAQ(\'' + escapeAttr(category) + '\',\'' + escapeAttr(faq.id) + '\')" title="Delete FAQ"><i class="fas fa-trash"></i></button>' +
        '</div></div></div>';
}

function editFAQ(category, id) {
    apiFetch('/api/faqs/' + category + '/' + id)
        .then(function (r) { return r.json().then(function (data) { if (!r.ok) throw data; return data; }); })
        .then(function (faq) {
            var faqForm = document.getElementById('adminFAQForm');
            if (faqForm) {
                faqForm.style.display = 'block';
                var editId = document.getElementById('editFAQId');
                if (editId) editId.value = faq.id;
                document.getElementById('newFAQCategory').value = category;
                document.getElementById('newFAQQuestion').value = faq.question;
                document.getElementById('newFAQAnswer').value = faq.answer;
                var formTitle = document.getElementById('faqFormTitle');
                if (formTitle) formTitle.innerHTML = '<i class="fas fa-edit"></i> Edit FAQ';
                var submitBtn = document.getElementById('submitFAQBtn');
                if (submitBtn) submitBtn.innerHTML = '<i class="fas fa-save"></i> Update FAQ';
            }
        })
        .catch(function (err) { alert('Error loading FAQ for editing: ' + (err.error || err.message || 'Unknown error')); });
}

function deleteFAQ(category, id) {
    if (!confirm('Are you sure you want to delete this FAQ?')) return;
    apiFetch('/api/faqs/' + category + '/' + id, { method: 'DELETE' })
        .then(function (r) { return r.json().then(function (data) { if (!r.ok) throw data; return data; }); })
        .then(function () { renderAdminFAQs(); alert('FAQ deleted successfully!'); })
        .catch(function (err) { alert('Error deleting FAQ: ' + (err.error || err.message || 'Unknown error')); });
}

function setupNotificationButtons() {
    var path = window.location.pathname || '';
    
    // Setup notification button click handlers
    var notificationBtn = null;
    var modalId = null;
    
    if (path.indexOf('/admin/') !== -1) {
        notificationBtn = document.getElementById('adminNotificationsBtn');
        modalId = 'adminNotificationsModal';
    } else if (path.indexOf('/client/') !== -1) {
        notificationBtn = document.getElementById('clientNotificationBtn');
        modalId = 'clientNotificationsModal';
    } else if (path.indexOf('/employee/') !== -1) {
        notificationBtn = document.getElementById('employeeNotificationsBtn');
        modalId = 'employeeNotificationsModal';
    } else if (path.indexOf('/foreman/') !== -1) {
        notificationBtn = document.getElementById('foremanNotificationsBtn');
        modalId = 'foremanNotificationsModal';
    }
    
    if (notificationBtn && modalId) {
        notificationBtn.addEventListener('click', function(e) {
            e.preventDefault();
            openPortalNotificationsModal(modalId);
        });
    }
    
    // Initial badge refresh
    refreshNotificationsBadge();
    
    // Refresh badge every 30 seconds
    setInterval(refreshNotificationsBadge, 30000);
}