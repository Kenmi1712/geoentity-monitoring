let autoRefreshInterval = null;
let filterCheckInterval = null;
let currentFilter = 'all';
let allEndpoints = [];
let currentTab = 'basic';
let currentDetailPage = 1;
let currentDetailSourceId = null;

// Tab switching
function switchTab(tabName) {
    currentTab = tabName;
    
    var tabButtons = document.querySelectorAll('.tab-btn');
    for (var i = 0; i < tabButtons.length; i++) {
        tabButtons[i].classList.remove('active');
    }
    event.target.closest('.tab-btn').classList.add('active');
    
    document.getElementById('basicTab').classList.remove('active');
    document.getElementById('filterTab').classList.remove('active');
    
    if (tabName === 'basic') {
        document.getElementById('basicTab').classList.add('active');
    } else {
        document.getElementById('filterTab').classList.add('active');
        loadAllFilterResults();
    }
}

// Basic monitoring functions
async function runCheck() {
    document.getElementById('loadingOverlay').classList.add('active');
    
    try {
        const response = await fetch('/geoentity_monitoring/api/check');
        const data = await response.json();
        updateDashboard(data);
    } catch (error) {
        console.error('Error:', error);
        showError('Failed to fetch data. Please check your connection.');
    } finally {
        document.getElementById('loadingOverlay').classList.remove('active');
    }
}

function showError(message) {
    const mainStatusDiv = document.getElementById('mainApiStatus');
    mainStatusDiv.innerHTML = '<div class="error-message">❌ ' + message + '</div>';
}

function updateDashboard(data) {
    const mainStatus = data.sources;
    const mainStatusDiv = document.getElementById('mainApiStatus');
    const mainIndicator = document.getElementById('mainStatus');
    
    if (mainStatus.status === 'success') {
        mainIndicator.className = 'status-indicator success';
        mainStatusDiv.innerHTML = 
            '<div class="endpoint-stats">' +
                '<span><strong>Status:</strong> ✓ 200 OK</span>' +
                '<span><strong>Response Time:</strong> ' + mainStatus.response_time + 'ms</span>' +
                '<span><strong>Total Sources:</strong> ' + mainStatus.data.count + '</span>' +
                '<span><strong>Timestamp:</strong> ' + mainStatus.timestamp + '</span>' +
            '</div>';
    } else {
        mainIndicator.className = 'status-indicator error';
        mainStatusDiv.innerHTML = 
            '<div class="error-message">' +
                '❌ <strong>Status:</strong> Failed<br>' +
                '<strong>Error:</strong> ' + (mainStatus.error || 'Unknown error') +
            '</div>';
    }

    allEndpoints = data.geoentities || [];
    updateStats();
    displayEndpoints(allEndpoints);
    document.getElementById('lastUpdateText').textContent = 'Last updated: ' + data.last_check;
}

function updateStats() {
    const total = allEndpoints.length;
    const success = allEndpoints.filter(function(e) {
        return e.status === 'success';
    }).length;
    const failed = total - success;
    const successRate = total > 0 ? ((success / total) * 100).toFixed(1) : 0;
    const avgResponse = total > 0 
        ? (allEndpoints.reduce(function(sum, e) {
            return sum + e.response_time;
        }, 0) / total).toFixed(1)
        : 0;

    animateValue('totalEndpoints', parseInt(document.getElementById('totalEndpoints').textContent) || 0, total, 500);
    animateValue('successCount', parseInt(document.getElementById('successCount').textContent) || 0, success, 500);
    animateValue('failedCount', parseInt(document.getElementById('failedCount').textContent) || 0, failed, 500);
    
    document.getElementById('successRate').textContent = successRate + '%';
    document.getElementById('avgResponse').textContent = avgResponse;
}

function animateValue(id, start, end, duration) {
    const element = document.getElementById(id);
    const range = end - start;
    const increment = range / (duration / 16);
    let current = start;
    
    const timer = setInterval(function() {
        current += increment;
        if ((increment > 0 && current >= end) || (increment < 0 && current <= end)) {
            current = end;
            clearInterval(timer);
        }
        element.textContent = Math.round(current);
    }, 16);
}

function displayEndpoints(endpoints) {
    const grid = document.getElementById('endpointsGrid');
    
    if (endpoints.length === 0) {
        grid.innerHTML = '<p class="placeholder-text">No endpoints match the current filter.</p>';
        return;
    }

    let html = '';
    for (var i = 0; i < endpoints.length; i++) {
        var endpoint = endpoints[i];
        var apiUrl = endpoint.url || '';
        
        html += '<div class="endpoint-card">' +
            '<div class="endpoint-header">' +
                '<span class="status-indicator ' + endpoint.status + '"></span>' +
                '<div class="endpoint-info">' +
                    '<div class="endpoint-name">' + endpoint.name + '</div>' +
                    '<div class="endpoint-meta">' +
                        '<span class="badge">' + endpoint.category + '</span>' +
                        '<span>📁 ' + endpoint.project + '</span>' +
                        '<span>🔑 ID: ' + endpoint.id + '</span>' +
                    '</div>' +
                '</div>' +
            '</div>' +
            '<div class="endpoint-stats">' +
                '<span>⚡ ' + endpoint.response_time + 'ms</span>' +
                '<span>📊 ' + endpoint.count + ' entities</span>' +
                '<span>🕐 ' + endpoint.timestamp + '</span>' +
            '</div>' +
            '<div class="endpoint-actions">' +
                '<a href="' + apiUrl + '" target="_blank" class="btn-small">🔗 Open API</a>' +
                '<button class="btn-small btn-primary-small" onclick="startFilterCheck(' + endpoint.id + ')">' +
                    '🔍 Run Filter Check' +
                '</button>' +
            '</div>';
        
        if (endpoint.error) {
            html += '<div class="error-message">❌ <strong>Error:</strong> ' + endpoint.error + '</div>';
        }
        
        html += '</div>';
    }
    
    grid.innerHTML = html;
}

function filterEndpoints() {
    const searchTerm = document.getElementById('searchBox').value.toLowerCase();
    let filtered = allEndpoints.slice();

    if (currentFilter !== 'all') {
        filtered = filtered.filter(function(e) {
            return e.status === currentFilter;
        });
    }

    if (searchTerm) {
        filtered = filtered.filter(function(e) {
            return e.name.toLowerCase().indexOf(searchTerm) !== -1 ||
                   e.category.toLowerCase().indexOf(searchTerm) !== -1 ||
                   e.project.toLowerCase().indexOf(searchTerm) !== -1;
        });
    }

    displayEndpoints(filtered);
}

function setFilter(filter) {
    currentFilter = filter;
    var buttons = document.querySelectorAll('.filter-btn');
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.remove('active');
        if (buttons[i].getAttribute('data-filter') === filter) {
            buttons[i].classList.add('active');
        }
    }
    filterEndpoints();
}

function toggleAutoRefresh() {
    const checkbox = document.getElementById('autoRefresh');
    
    if (checkbox.checked) {
        const interval = parseInt(document.getElementById('refreshInterval').value) * 1000;
        autoRefreshInterval = setInterval(runCheck, interval);
        runCheck();
    } else {
        if (autoRefreshInterval) {
            clearInterval(autoRefreshInterval);
            autoRefreshInterval = null;
        }
    }
}

// Filter Check Functions
async function startFilterCheck(sourceId) {
    try {
        document.getElementById('loadingOverlay').classList.add('active');
        
        const response = await fetch('/geoentity_monitoring/api/filter-check/start/' + sourceId, {
            method: 'POST'
        });
        
        const data = await response.json();
        
        if (data.status === 'started') {
            document.querySelectorAll('.tab-btn')[1].click();
            document.getElementById('filterCheckStatus').style.display = 'block';
            document.getElementById('filterCheckBadge').style.display = 'inline';
            startFilterCheckPolling(sourceId);
        } else {
            alert('Error: ' + data.error);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Failed to start filter check');
    } finally {
        document.getElementById('loadingOverlay').classList.remove('active');
    }
}

async function runAllFilterChecks() {
    if (confirm('This will check all sources with their geoentities. This may take 10-30 minutes. Continue?')) {
        try {
            document.getElementById('loadingOverlay').classList.add('active');
            document.getElementById('runAllBtn').disabled = true;
            
            const response = await fetch('/geoentity_monitoring/api/filter-check/start-all', {
                method: 'POST'
            });
            
            const data = await response.json();
            
            if (data.status === 'started') {
                document.querySelectorAll('.tab-btn')[1].click();
                document.getElementById('filterCheckStatus').style.display = 'block';
                document.getElementById('filterCheckBadge').style.display = 'inline';
                startFilterCheckPolling(null);
            } else {
                alert('Error: ' + data.error);
                document.getElementById('runAllBtn').disabled = false;
            }
        } catch (error) {
            console.error('Error:', error);
            alert('Failed to start filter check');
            document.getElementById('runAllBtn').disabled = false;
        } finally {
            document.getElementById('loadingOverlay').classList.remove('active');
        }
    }
}

function startFilterCheckPolling(sourceId) {
    if (filterCheckInterval) {
        clearInterval(filterCheckInterval);
    }
    
    filterCheckInterval = setInterval(function() {
        updateFilterCheckStatus(sourceId);
    }, 1000);
}

async function updateFilterCheckStatus(sourceId) {
    try {
        const response = await fetch('/geoentity_monitoring/api/filter-check/status');
        const status = await response.json();
        
        if (status.last_daily_check) {
            var elem = document.getElementById('lastDailyCheck');
            if (elem) {
                elem.textContent = 'Last auto-check: ' + status.last_daily_check;
            }
        }
        
        if (status.running) {
            if (status.total_sources > 0) {
                var progressPercent = status.total_sources > 0 ? 
                    (status.completed_sources / status.total_sources * 100) : 0;
                
                document.getElementById('filterStatusText').textContent = 
                    'Checking all sources: ' + (status.current_source || 'Initializing...');
                document.getElementById('filterProgress').textContent = 
                    status.completed_sources + '/' + status.total_sources + ' sources';
                document.getElementById('filterProgressBar').style.width = progressPercent + '%';
                document.getElementById('currentCheckInfo').textContent = 
                    'Current entity: ' + (status.current_entity || 'Please wait...');
            } else {
                var progressPercent = status.total > 0 ? (status.progress / status.total * 100) : 0;
                
                document.getElementById('filterStatusText').textContent = 
                    'Checking: ' + (status.current_source || 'Initializing...');
                document.getElementById('filterProgress').textContent = 
                    status.progress + '/' + status.total;
                document.getElementById('filterProgressBar').style.width = progressPercent + '%';
                document.getElementById('currentCheckInfo').textContent = 
                    'Current: ' + (status.current_entity || 'Please wait...');
            }
        } else {
            clearInterval(filterCheckInterval);
            filterCheckInterval = null;
            
            document.getElementById('filterCheckStatus').style.display = 'none';
            document.getElementById('filterCheckBadge').style.display = 'none';
            var runBtn = document.getElementById('runAllBtn');
            if (runBtn) runBtn.disabled = false;
            
            loadAllFilterResults();
        }
    } catch (error) {
        console.error('Error polling status:', error);
    }
}

async function loadAllFilterResults() {
    try {
        var summaryGrid = document.getElementById('filterSummaryGrid');
        if (!summaryGrid) {
            console.error('filterSummaryGrid element not found');
            return;
        }
        
        summaryGrid.innerHTML = '<p class="placeholder-text">Loading summary...</p>';
        
        const response = await fetch('/geoentity_monitoring/api/filter-check/summary');
        const summary = await response.json();
        
        displayFilterSummary(summary);
    } catch (error) {
        console.error('Error loading summary:', error);
        var summaryGrid = document.getElementById('filterSummaryGrid');
        if (summaryGrid) {
            summaryGrid.innerHTML = '<p class="placeholder-text">Error loading results. Please try again.</p>';
        }
    }
}

function displayFilterSummary(summary) {
    const grid = document.getElementById('filterSummaryGrid');
    
    if (!grid) {
        console.error('filterSummaryGrid element not found');
        return;
    }
    
    if (Object.keys(summary).length === 0) {
        grid.innerHTML = '<p class="placeholder-text">No filter checks completed yet. Run a filter check from the Basic Monitoring tab.</p>';
        return;
    }
    
    let html = '';
    
    for (let key in summary) {
        const s = summary[key];
        const successRate = s.total_checks > 0 ? ((s.success_count / s.total_checks) * 100).toFixed(1) : 0;
        
        html += '<div class="source-summary-card" onclick="openDetailModal(' + s.source_id + ')">' +
            '<div class="source-summary-header">' +
                '<div class="source-summary-id">Source ' + s.source_id + '</div>' +
                '<div class="source-summary-type">' + (s.type || 'N/A') + '</div>' +
            '</div>' +
            '<div class="source-summary-stats">' +
                '<div class="source-summary-stat">' +
                    '<span class="source-summary-stat-label">Total Checks</span>' +
                    '<span class="source-summary-stat-value">' + s.total_checks + '</span>' +
                '</div>' +
                '<div class="source-summary-stat">' +
                    '<span class="source-summary-stat-label">Success Rate</span>' +
                    '<span class="source-summary-stat-value success">' + successRate + '%</span>' +
                '</div>' +
                '<div class="source-summary-stat">' +
                    '<span class="source-summary-stat-label">Success</span>' +
                    '<span class="source-summary-stat-value success">' + s.success_count + '</span>' +
                '</div>' +
                '<div class="source-summary-stat">' +
                    '<span class="source-summary-stat-label">Failed</span>' +
                    '<span class="source-summary-stat-value error">' + s.fail_count + '</span>' +
                '</div>' +
                '<div class="source-summary-stat">' +
                    '<span class="source-summary-stat-label">Avg Time</span>' +
                    '<span class="source-summary-stat-value">' + s.avg_response_time + 'ms</span>' +
                '</div>' +
                '<div class="source-summary-stat">' +
                    '<span class="source-summary-stat-label">Status</span>' +
                    '<span class="source-summary-stat-value">' + (s.status || 'N/A') + '</span>' +
                '</div>' +
            '</div>' +
        '</div>';
    }
    
    grid.innerHTML = html;
}

async function openDetailModal(sourceId) {
    currentDetailSourceId = sourceId;
    currentDetailPage = 1;
    
    document.getElementById('detailModal').style.display = 'flex';
    document.getElementById('modalTitle').textContent = 'Source ' + sourceId + ' - Loading...';
    document.getElementById('modalBody').innerHTML = '<p class="placeholder-text">Loading details...</p>';
    
    await loadDetailPage(sourceId, 1);
}

function closeDetailModal() {
    document.getElementById('detailModal').style.display = 'none';
    currentDetailSourceId = null;
    currentDetailPage = 1;
}

async function loadDetailPage(sourceId, page) {
    try {
        const response = await fetch('/geoentity_monitoring/api/filter-check/result/' + sourceId + '/paginated?page=' + page + '&per_page=50');
        const data = await response.json();
        
        displayDetailPage(data);
    } catch (error) {
        console.error('Error loading details:', error);
        document.getElementById('modalBody').innerHTML = '<p class="placeholder-text">Error loading details.</p>';
    }
}

function displayDetailPage(data) {
    document.getElementById('modalTitle').textContent = 
        'Source ' + data.source_id + ' - Page ' + data.pagination.page + ' of ' + data.pagination.total_pages;
    
    let html = '<div class="filter-checks-grid">';
    
    for (let i = 0; i < data.checks.length; i++) {
        const check = data.checks[i];
        const statusClass = check.status === 'success' ? 'success' : 'error';
        const statusIcon = check.status === 'success' ? '✓' : '✗';
        
        html += '<div class="filter-check-item ' + statusClass + '">' +
            '<div class="filter-check-info">' +
                '<div class="filter-check-name">' + statusIcon + ' ';
        
        if (check.entity_name) {
            html += check.entity_name + ' (' + check.geoentity_id + ')';
        } else if (check.bbox) {
            html += 'BBox: ' + check.bbox;
        } else {
            html += check.geoentity_id || 'Check';
        }
        
        html += '</div>' +
            '<div class="filter-check-details">';
        
        if (check.parent_name) {
            html += 'Parent: ' + check.parent_name + ' | ';
        }
        
        html += '<a href="' + check.url + '" target="_blank" style="color: #667eea;">🔗 Open</a>' +
            '</div>' +
            '</div>' +
            '<div class="filter-check-stats">' +
                '<span>' + check.response_time + 'ms</span>' +
                '<span>Count: ' + (check.count || 0) + '</span>' +
            '</div>' +
        '</div>';
    }
    
    html += '</div>';
    
    document.getElementById('modalBody').innerHTML = html;
    displayPagination(data.pagination);
}

function displayPagination(pagination) {
    let html = '';
    
    html += '<button class="pagination-btn" onclick="changePage(' + (pagination.page - 1) + ')" ' + 
        (pagination.has_prev ? '' : 'disabled') + '>← Previous</button>';
    
    html += '<span style="padding: 0 16px; font-weight: 600; color: #4a5568;">Page ' + 
        pagination.page + ' of ' + pagination.total_pages + '</span>';
    
    html += '<button class="pagination-btn" onclick="changePage(' + (pagination.page + 1) + ')" ' + 
        (pagination.has_next ? '' : 'disabled') + '>Next →</button>';
    
    document.getElementById('paginationControls').innerHTML = html;
}

function changePage(page) {
    currentDetailPage = page;
    loadDetailPage(currentDetailSourceId, page);
}

// Initial check on page load
window.onload = function() {
    setTimeout(runCheck, 500);
};
