(function() {
// Wait for DOM if script is deferred
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function() {
    init();
  });
} else {
  init();
}
    
     function init() {
     // Auth gate is handled by inline script in index.html (secret.json fetch)
     // No duplicate fetch here — avoids double 404 in console

     // Global error handlers for production
     window.onerror = function(message, source, lineno, colno, error) {
       showError(window.i18n.t('meta.genericError', currentLang, 'An error occurred. Please refresh the page.'));
       return false;
     };

    window.onunhandledrejection = function(event) {
      showError(window.i18n.t('meta.genericError', currentLang, 'An error occurred. Please refresh the page.'));
    };

    var worker;
    try {
      var pathParts = window.location.pathname.split('/').filter(Boolean);
      var baseUrl = pathParts.length > 0 ? '/' + pathParts[0] : '';
      
      worker = new Worker(baseUrl + 'newsWorker.js');
      worker.postMessage({ type: 'init', baseUrl: baseUrl });
    } catch (e) {
      showError(window.i18n.t('meta.failedToInitializeNews', currentLang));
      return;
    }

    var articlesContainer = document.getElementById('news-feed-articles');
    var errorContainer = document.getElementById('news-feed-error');
    
    if (!articlesContainer || !errorContainer) {
      console.error('News feed containers not found:', { articlesContainer, errorContainer });
      showError(window.i18n.t('meta.unableToLoadNews', currentLang));
      return;
    }

    var currentLang = getPreferredLanguage();

     function getPreferredLanguage() {
       var cookieRow = document.cookie.split('; ').find(function(row) { return row.startsWith('lsn_lang='); });
       if (cookieRow) {
         var langCookie = cookieRow.split('=')[1];
         if (langCookie) return langCookie;
       }
       var browserLang = navigator.language || navigator.userLanguage;
       if (browserLang && browserLang.startsWith('it')) return 'it';
       if (browserLang && browserLang.startsWith('en')) return 'en';
       return 'it';
     }

    // Initialize i18n
    var translations = window.i18n.initI18n(currentLang);

    function setLanguageCookie(lang) {
      document.cookie = 'lsn_lang=' + lang + '; expires=Fri, 31 Dec 9999 23:59:59 GMT; path=/';
    }

     var STORAGE_KEYS = {
       ARTICLES: function(lang) { return 'lsn_articles_' + lang; },
       LANG: 'lsn_lang',
       HASH: 'lsn_hash',
       VERSION: 'lsn_version',
       APP_VERSION: 'lsn_app_version',
       FEED_VERSION: 'lsn_feed_version'
     };

    function compressAndStore(lang, articles) {
      try {
        var articlesJson = JSON.stringify(articles);
        var compressed = LZString.compressToBase64(articlesJson);
        localStorage.setItem(STORAGE_KEYS.ARTICLES(lang), compressed);
      } catch (e) {
        // Silent fail
      }
    }

function retrieveAndDecompress(lang) {
  try {
    // Try to get articles for requested language
    var compressed = localStorage.getItem(STORAGE_KEYS.ARTICLES(lang));
    if (compressed) {
      var decompressed = LZString.decompressFromBase64(compressed);
      return decompressed ? JSON.parse(decompressed) : null;
    }
    
    // If not found, try to get articles from ANY language storage key
    // (since all language keys contain the full articles dataset)
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (key.startsWith('tlf_articles_')) {
        compressed = localStorage.getItem(key);
        if (compressed) {
          var decompressed = LZString.decompressFromBase64(compressed);
          return decompressed ? JSON.parse(decompressed) : null;
        }
      }
    }
    
    return null;
  } catch (e) {
    localStorage.removeItem(STORAGE_KEYS.ARTICLES(lang));
    return null;
  }
}

    function storeHash(hash) {
      localStorage.setItem(STORAGE_KEYS.HASH, hash);
    }

    function retrieveHash() {
      return localStorage.getItem(STORAGE_KEYS.HASH);
    }

    function retrieveVersion() {
      return localStorage.getItem(STORAGE_KEYS.FEED_VERSION);
    }

    function storeVersion(version) {
      localStorage.setItem(STORAGE_KEYS.FEED_VERSION, version);
    }

    function clearArticleStorage(lang) {
      localStorage.removeItem(STORAGE_KEYS.ARTICLES(lang));
      localStorage.removeItem(STORAGE_KEYS.HASH);
    }

    function handleMigration() {
      var storedVersion = localStorage.getItem(STORAGE_KEYS.VERSION);
      var CURRENT_SCHEMA_VERSION = '2.0.0';
      if (!storedVersion || storedVersion !== CURRENT_SCHEMA_VERSION) {
        Object.keys(localStorage).forEach(function(key) {
          if (key.startsWith('lsn_')) {
            localStorage.removeItem(key);
          }
        });
        localStorage.setItem(STORAGE_KEYS.VERSION, CURRENT_SCHEMA_VERSION);
        return true;
      }
      return false;
    }

     function initializeOfflineFirst() {
       handleMigration();
       try {
         var storedArticles = retrieveAndDecompress(currentLang);
         if (storedArticles && storedArticles.length > 0) {
           allArticles = storedArticles;
           var filteredArticles = storedArticles.filter(function(article) { return article.lang === currentLang; });
           renderArticles(filteredArticles);
           worker.postMessage({ type: 'refresh' });
         }
       } catch (e) {
         // Fetch normally
       }
     }

    function createArticleElement(article) {
      var card = document.createElement('article');
      card.className = 'bg-surface-container-low p-8 border-t-4 border-primary hover:bg-surface-container-high transition-colors group';

      var title = document.createElement('h3');
      title.className = 'font-headline text-xl font-bold text-on-surface mb-2 group-hover:text-primary transition-colors';
      title.textContent = article.title;
      card.appendChild(title);

      if (article.date) {
        var date = document.createElement('span');
        date.className = 'font-label text-xs text-on-surface-variant uppercase tracking-wider';
        date.textContent = article.date;
        card.appendChild(date);
      }

      if (article.tags && article.tags.length > 0) {
        var tagsRow = document.createElement('div');
        tagsRow.className = 'flex flex-wrap gap-2 mt-3 mb-4';
        article.tags.forEach(function(tag) {
          var tagEl = document.createElement('span');
          tagEl.className = 'font-label text-[10px] uppercase tracking-widest text-on-surface-variant bg-surface-container-highest px-2 py-1';
          tagEl.textContent = tag;
          tagsRow.appendChild(tagEl);
        });
        card.appendChild(tagsRow);
      }

      if (article.content) {
        var excerpt = document.createElement('p');
        excerpt.className = 'font-body text-sm text-on-surface-variant leading-relaxed mt-3 mb-4';
        var text = stripHtml(article.html || article.content);
        excerpt.textContent = text.split(' ').slice(0, 50).join(' ') + '...';
        card.appendChild(excerpt);
        
        // Read more button
        var readMoreBtn = document.createElement('a');
        readMoreBtn.href = '/blog/' + article.id + '/';
        readMoreBtn.className = 'inline-flex items-center gap-2 text-primary hover:text-primary-container transition-colors font-label text-sm uppercase tracking-wider';
        var readMoreText = document.createElement('span');
        readMoreText.textContent = window.i18n.t('article.readMore', currentLang);
        readMoreBtn.appendChild(readMoreText);
        var arrowIcon = document.createElement('span');
        arrowIcon.className = 'material-symbols-outlined text-sm';
        arrowIcon.textContent = 'arrow_forward';
        readMoreBtn.appendChild(arrowIcon);
        card.appendChild(readMoreBtn);
      }

      if (allArticles.length > 0) {
        var related = getRelatedArticles(article, 2);
        renderRelatedArticles(related, card);
      }

      // Social share buttons
      var shareRow = document.createElement('div');
      shareRow.className = 'flex gap-3 mt-4 pt-4 border-t border-outline-variant/20';
      
      var linkedinBtn = document.createElement('a');
      linkedinBtn.className = 'text-on-surface-variant hover:text-[#0077b5] transition-colors text-sm font-label';
      linkedinBtn.href = 'https://www.linkedin.com/shareArticle?mini=true&url=' + encodeURIComponent('https://lucasacchi.net/') + '&title=' + encodeURIComponent(article.title);
      linkedinBtn.target = '_blank';
      linkedinBtn.title = 'Share on LinkedIn';
      var linkedinIcon = document.createElement('span');
      linkedinIcon.className = 'material-symbols-outlined';
      linkedinIcon.textContent = 'work';
      linkedinBtn.appendChild(linkedinIcon);
      shareRow.appendChild(linkedinBtn);
      
      var emailBtn = document.createElement('a');
      emailBtn.className = 'text-on-surface-variant hover:text-primary transition-colors text-sm font-label';
      emailBtn.href = 'mailto:?subject=' + encodeURIComponent(article.title) + '&body=' + encodeURIComponent(article.title + '\n\nhttps://lucasacchi.net/');
      emailBtn.title = 'Share via email';
      var emailIcon = document.createElement('span');
      emailIcon.className = 'material-symbols-outlined';
      emailIcon.textContent = 'mail';
      emailBtn.appendChild(emailIcon);
      shareRow.appendChild(emailBtn);
      
      var copyBtn = document.createElement('button');
      copyBtn.className = 'text-on-surface-variant hover:text-primary transition-colors text-sm font-label';
      copyBtn.title = 'Copy link';
      var copyIcon = document.createElement('span');
      copyIcon.className = 'material-symbols-outlined';
      copyIcon.textContent = 'link';
      copyBtn.appendChild(copyIcon);
      copyBtn.addEventListener('click', function() {
        navigator.clipboard.writeText('https://lucasacchi.net/').then(function() {
          copyIcon.textContent = 'check';
          setTimeout(function() { copyIcon.textContent = 'link'; }, 2000);
        });
      });
      shareRow.appendChild(copyBtn);
      
      card.appendChild(shareRow);

      return card;
    }

    function stripHtml(html) {
      return html.replace(/<[^>]*>/g, '');
    }

    function renderArticles(articles) {
      // Save filtered articles and reset pagination to page 0
      currentFilteredArticles = articles;
      currentPage = 0;
      renderPage(0);
    }

    function renderPage(page) {
      var skeleton = document.getElementById('news-feed-skeleton');
      if (skeleton) skeleton.remove();
      while (articlesContainer.firstChild) {
        articlesContainer.removeChild(articlesContainer.firstChild);
      }

      if (currentFilteredArticles.length === 0) {
        var noArticlesMsg = document.createElement('div');
        noArticlesMsg.className = 'col-span-full text-center py-12';
        noArticlesMsg.innerHTML = '<p class="font-body text-lg text-on-surface-variant">' + window.i18n.t('status.noArticlesFound', currentLang) + '</p>';
        articlesContainer.appendChild(noArticlesMsg);
      } else {
        var start = page * PAGE_SIZE;
        var end = start + PAGE_SIZE;
        var pageArticles = currentFilteredArticles.slice(start, end);

        pageArticles.forEach(function(article) {
          articlesContainer.appendChild(createArticleElement(article));
        });
      }

      updatePaginationControls(page);
    }

    function updatePaginationControls(page) {
      var totalPages = Math.ceil(currentFilteredArticles.length / PAGE_SIZE);
      var paginationContainer = document.getElementById('blog-pagination-container');

      // Desktop pagination
      if (paginationContainer) {
        paginationContainer.innerHTML = '';

        if (totalPages > 1) {
          var paginationDiv = document.createElement('div');
          paginationDiv.className = 'hidden md:flex justify-center items-center gap-6 mt-12';
          paginationDiv.id = 'blog-pagination';

          // Prev button
          var prevBtn = document.createElement('button');
          prevBtn.className = 'font-label text-xs uppercase tracking-wider text-on-surface-variant hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
          prevBtn.textContent = '← ' + window.i18n.t('pagination.prev', currentLang, 'Precedente');
          prevBtn.disabled = page === 0;
          prevBtn.addEventListener('click', function() {
            if (page > 0) {
              currentPage = page - 1;
              renderPage(currentPage);
              document.getElementById('blog').scrollIntoView({ behavior: 'smooth' });
            }
          });
          paginationDiv.appendChild(prevBtn);

          // Page info
          var pageInfo = document.createElement('span');
          pageInfo.className = 'font-label text-xs uppercase tracking-wider text-on-surface-variant';
          pageInfo.textContent = (page + 1) + ' / ' + totalPages;
          paginationDiv.appendChild(pageInfo);

          // Next button
          var nextBtn = document.createElement('button');
          nextBtn.className = 'font-label text-xs uppercase tracking-wider text-on-surface-variant hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
          nextBtn.textContent = window.i18n.t('pagination.next', currentLang, 'Successivo') + ' →';
          nextBtn.disabled = page >= totalPages - 1;
          nextBtn.addEventListener('click', function() {
            if (page < totalPages - 1) {
              currentPage = page + 1;
              renderPage(currentPage);
              document.getElementById('blog').scrollIntoView({ behavior: 'smooth' });
            }
          });
          paginationDiv.appendChild(nextBtn);

          paginationContainer.appendChild(paginationDiv);
        }
      }

      // Mobile "Load More" button
      var loadMoreBtn = document.getElementById('blog-load-more');
      if (loadMoreBtn) {
        var hasMore = (page + 1) * PAGE_SIZE < currentFilteredArticles.length;
        if (hasMore) {
          loadMoreBtn.style.display = '';
          loadMoreBtn.onclick = function() {
            currentPage++;
            var start = currentPage * PAGE_SIZE;
            var end = start + PAGE_SIZE;
            var newArticles = currentFilteredArticles.slice(start, end);
            newArticles.forEach(function(article) {
              articlesContainer.appendChild(createArticleElement(article));
            });
            if ((currentPage + 1) * PAGE_SIZE >= currentFilteredArticles.length) {
              loadMoreBtn.style.display = 'none';
            }
          };
        } else {
          loadMoreBtn.style.display = 'none';
        }
      }
    }

    var allArticles = [];

    // Pagination state
    var PAGE_SIZE = 6;
    var currentPage = 0;
    var currentFilteredArticles = [];

    function debounce(func, wait) {
      var timeout;
      return function() {
        var context = this, args = arguments;
        clearTimeout(timeout);
        timeout = setTimeout(function() {
          func.apply(context, args);
        }, wait);
      };
    }

    function filterArticles(query) {
      var q = query.toLowerCase().trim();
      if (!q) {
        return allArticles.filter(function(a) { return a.lang === currentLang; });
      }
      return allArticles.filter(function(a) {
        if (a.lang !== currentLang) return false;
        var title = (a.title || '').toLowerCase();
        var content = (a.content || '').toLowerCase();
        var tags = (a.tags || []).join(' ').toLowerCase();
        return title.includes(q) || content.includes(q) || tags.includes(q);
      });
    }
    
    function setupSearch() {
      var searchInput = document.getElementById('news-search');
      if (searchInput) {
        searchInput.addEventListener('input', debounce(function(e) {
          var filtered = filterArticles(e.target.value);
          renderArticles(filtered);
        }, 300));
      }
    }

    function showToast(message, type) {
      type = type || 'info';
      var toastContainer = document.getElementById('toast-container');
      if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toast-container';
        toastContainer.style.cssText = 'position:fixed;top:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:8px;';
        document.body.appendChild(toastContainer);
      }

      var toast = document.createElement('div');
      var bgColor = type === 'success' ? 'bg-primary-container' : type === 'error' ? 'bg-error-container' : 'bg-surface-container-high';
      var textColor = type === 'success' ? 'text-on-primary-container' : type === 'error' ? 'text-on-error-container' : 'text-on-surface';

      toast.className = 'font-body text-sm ' + bgColor + ' ' + textColor + ' px-4 py-3 rounded border border-outline-variant/20 shadow-lg animate-slideIn';
      toast.textContent = message;
      toastContainer.appendChild(toast);

      setTimeout(function() {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s';
        setTimeout(function() { toast.remove(); }, 300);
      }, 4000);
    }

    function setupPushNotifications() {
      var pushBtn = document.getElementById('push-enable-btn');
      var pushBtnMobile = document.getElementById('push-enable-btn-mobile');
      if (!pushBtn && !pushBtnMobile) return;

      function updateButtonState() {
        if (Notification.permission === 'granted') {
          if (pushBtn) {
            pushBtn.style.opacity = '0.5';
            pushBtn.disabled = true;
            pushBtn.title = 'Notifiche abilitate ✓';
          }
          if (pushBtnMobile) {
            pushBtnMobile.style.opacity = '0.5';
            pushBtnMobile.disabled = true;
            pushBtnMobile.title = 'Notifiche abilitate ✓';
          }
        }
      }

      function handlePushClick() {
        if (Notification.permission === 'granted') {
          updateButtonState();
        } else if (Notification.permission !== 'denied') {
          Notification.requestPermission().then(function(permission) {
            if (permission === 'granted') {
              updateButtonState();
              showToast('Notifiche abilitate! Riceverai avvisi per i nuovi articoli.', 'success');
            }
          });
        }
      }

      if (pushBtn) {
        pushBtn.addEventListener('click', handlePushClick);
      }
      if (pushBtnMobile) {
        pushBtnMobile.addEventListener('click', handlePushClick);
      }

      updateButtonState();
    }
    
    function getRelatedArticles(currentArticle, limit) {
      if (!currentArticle || !currentArticle.tags || currentArticle.tags.length === 0) return [];
      var currentTags = currentArticle.tags;

      /*
       * ⚡ Bolt Optimization: Schwartzian Transform for sorting related articles
       * What: Pre-calculate the tag intersection count (score) in a single pass before sorting, rather than recalculating it inside the sort comparator.
       * Why: The array `.sort()` method can call the comparator function multiple times per element (O(n log n)). Recalculating the tag intersections on every comparison leads to an O(n² log n) overall cost in worst-case scenarios, causing unnecessary UI thread blocking for large feeds.
       * Impact: Reduces intersection computations from O(n log n) comparisons to strictly O(n) during the map phase.
       * Measurement: Measure CPU time in Chrome DevTools during "Related Articles" rendering (or by benchmarking the `getRelatedArticles` function with an array of >500 articles).
       */
      return allArticles
        .filter(function(a) {
          return a.lang === currentLang && a.id !== currentArticle.id;
        })
        .map(function(a) {
          var sharedCount = a.tags.filter(function(t) { return currentTags.includes(t); }).length;
          return { article: a, score: sharedCount };
        })
        .filter(function(item) {
          return item.score > 0;
        })
        .sort(function(a, b) {
          return b.score - a.score;
        })
        .map(function(item) {
          return item.article;
        })
        .slice(0, limit || 3);
    }
    
    function renderRelatedArticles(related, container) {
      if (!related || related.length === 0 || !container) return;
      var relatedHeader = document.createElement('div');
      relatedHeader.className = 'mt-4 pt-4 border-t border-outline-variant/20';
      var relatedLabel = document.createElement('span');
      relatedLabel.className = 'font-label text-xs text-on-surface-variant uppercase tracking-widest';
      relatedLabel.textContent = 'Related';
      relatedHeader.appendChild(relatedLabel);
      container.appendChild(relatedHeader);
      related.forEach(function(article) {
        var link = document.createElement('a');
        link.className = 'block text-sm text-primary hover:text-primary-container mt-2 font-body';
        link.textContent = '→ ' + article.title;
        container.appendChild(link);
      });
    }

    function showError(message) {
      if (errorContainer) {
        errorContainer.textContent = message;
        errorContainer.classList.remove('hidden');
      }
    }

    var menuBtn = document.getElementById('mobile-menu-btn');
    var mobileMenu = document.getElementById('mobile-menu');
    if (menuBtn && mobileMenu) {
      menuBtn.addEventListener('click', function() {
        if (mobileMenu.classList.contains('hidden')) {
          mobileMenu.classList.remove('hidden');
          var icon = menuBtn.querySelector('.material-symbols-outlined');
          if (icon) icon.textContent = 'close';
          var firstLink = mobileMenu.querySelector('a');
          if (firstLink) firstLink.focus();
          function handleEscape(e) {
            if (e.key === 'Escape') {
              closeMenu();
              document.removeEventListener('keydown', handleEscape);
            }
          }
          document.addEventListener('keydown', handleEscape);
        } else {
          closeMenu();
        }
        function closeMenu() {
          mobileMenu.classList.add('hidden');
          var icon = menuBtn.querySelector('.material-symbols-outlined');
          if (icon) icon.textContent = 'menu';
          menuBtn.focus();
        }
      });
    }

    var copyrightEl = document.getElementById('copyright-years');
    if (copyrightEl) {
      copyrightEl.textContent = '2023 - ' + new Date().getFullYear();
    }

    var phoneEl = document.getElementById('phone-obf');
    if (phoneEl) {
      var p = '+39 ' + '393' + '92' + '42165';
      var phA = document.createElement('a');
      phA.href = 'tel:' + p;
      phA.textContent = p;
      phA.className = 'text-on-surface-variant hover:text-primary transition-colors';
      phoneEl.appendChild(phA);
    }

    var emailEl = document.getElementById('email-obf');
    if (emailEl) {
      var e = 'info' + '@' + 'lucasacchi.net';
      var emA = document.createElement('a');
      emA.href = 'mailto:' + e;
      emA.textContent = e;
      emA.className = 'text-on-surface-variant hover:text-primary transition-colors';
      emailEl.appendChild(emA);
    }

    worker.onmessage = function(e) {
      try {
        var msg = e.data;
        if (msg.type === 'news') {
          var previousHash = localStorage.getItem(STORAGE_KEYS.HASH);
          var isNewArticles = previousHash && previousHash !== msg.hash;

          compressAndStore(currentLang, msg.data);
          if (msg.hash) storeHash(msg.hash);
          if (msg.version) storeVersion(msg.version);
          allArticles = msg.data;
          var filteredArticles = msg.data.filter(function(article) { return article.lang === currentLang; });
          renderArticles(filteredArticles);

          if (isNewArticles) {
            showToast('📰 Nuovo articolo disponibile!', 'success');
          }
        } else if (msg.type === 'error') {
          showError('Unable to load news. Please check your connection.');
    } else if (msg.type === 'unchanged') {
      // Re-filter and re-render with current language
      var filteredArticles = allArticles.filter(function(article) { return article.lang === currentLang; });
      renderArticles(filteredArticles);
    } else if (msg.type === 'version-mismatch') {
      // Clear local cache and reload
      clearArticleStorage(currentLang);
      storeVersion(msg.newVersion);
    }
      } catch (err) {
        showError('An error occurred while loading news.');
      }
    };

    worker.onerror = function(e) {
      showError('Worker runtime error: ' + e.message);
    };

    function setupLanguageSwitcher() {
      var itBtn = document.getElementById('lang-it-btn');
      var enBtn = document.getElementById('lang-en-btn');
      var itBtnMobile = document.getElementById('lang-it-btn-mobile');
      var enBtnMobile = document.getElementById('lang-en-btn-mobile');

      function updateSwitcherUI(lang) {
        if (itBtn) {
          itBtn.classList.toggle('border-primary', lang === 'it');
          itBtn.classList.toggle('border-outline-variant/20', lang !== 'it');
        }
        if (enBtn) {
          enBtn.classList.toggle('border-primary', lang === 'en');
          enBtn.classList.toggle('border-outline-variant/20', lang !== 'en');
        }
        if (itBtnMobile) {
          itBtnMobile.classList.toggle('border-primary', lang === 'it');
          itBtnMobile.classList.toggle('border-outline-variant/20', lang !== 'it');
        }
        if (enBtnMobile) {
          enBtnMobile.classList.toggle('border-primary', lang === 'en');
          enBtnMobile.classList.toggle('border-outline-variant/20', lang !== 'en');
        }
      }

      function switchLanguage(lang) {
        currentLang = lang;
        setLanguageCookie(lang);
        
        // Update UI texts
        updateUITexts(lang);
        translations = window.i18n.initI18n(lang);
        
        // Refresh news worker
        worker.postMessage({ type: 'refresh' });
        updateSwitcherUI(lang);
        
        // Re-render search if active
        var searchInput = document.getElementById('news-search');
        if (searchInput && searchInput.value) {
          var filtered = filterArticles(searchInput.value);
          renderArticles(filtered);
        }
      }

      if (itBtn) {
        itBtn.addEventListener('click', function() {
          if (currentLang !== 'it') switchLanguage('it');
        });
      }
      if (enBtn) {
        enBtn.addEventListener('click', function() {
          if (currentLang !== 'en') switchLanguage('en');
        });
      }
      if (itBtnMobile) {
        itBtnMobile.addEventListener('click', function() {
          if (currentLang !== 'it') switchLanguage('it');
        });
      }
      if (enBtnMobile) {
        enBtnMobile.addEventListener('click', function() {
          if (currentLang !== 'en') switchLanguage('en');
        });
      }

      updateSwitcherUI(currentLang);
    }

    function updateUITexts(lang) {
      // Update document title and lang attribute
      document.documentElement.lang = lang;
      document.title = 'The Linux Formula — Tools, Apps, and Insights for the Open Source World';
      
      // Update meta description
      var metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.content = t('meta.description', lang);
      }
      
      // Update navigation
      updateNavTexts(lang);
      
      // Update hero section
      updateHeroTexts(lang);
      
      // Update sections
      updateSectionTexts(lang);
      
      // Update expert section
      updateExpertTexts(lang);
      
      // Update insights section
      updateInsightsTexts(lang);
      
      // Update broadcast section
      updateBroadcastTexts(lang);
      
      // Update footer
      updateFooterTexts(lang);
    }

    function updateNavTexts(lang) {
      // Update desktop nav items
      var desktopNavItems = document.querySelectorAll('#nav-home, #nav-chi-sono, #nav-corsi, #nav-blog, #nav-thelinuxformula, #nav-testimonianze, #nav-contattami');
      desktopNavItems.forEach(function(element) {
        if (element.id === 'nav-home') element.textContent = window.i18n.t('nav.home', lang);
        else if (element.id === 'nav-chi-sono') element.textContent = window.i18n.t('nav.chiSono', lang);
        else if (element.id === 'nav-corsi') element.textContent = window.i18n.t('nav.corsi', lang);
        else if (element.id === 'nav-blog') element.textContent = window.i18n.t('nav.blog', lang);
        else if (element.id === 'nav-thelinuxformula') element.textContent = window.i18n.t('nav.theLinuxFormula', lang);
        else if (element.id === 'nav-testimonianze') element.textContent = window.i18n.t('nav.testimonianze', lang);
        else if (element.id === 'nav-contattami') element.textContent = window.i18n.t('nav.contattami', lang);
      });

      // Update mobile nav items (separate elements)
      var mobileNavItems = document.querySelectorAll('#mobile-menu #nav-home, #mobile-menu #nav-chi-sono, #mobile-menu #nav-corsi, #mobile-menu #nav-blog, #mobile-menu #nav-thelinuxformula, #mobile-menu #nav-testimonianze, #mobile-menu #nav-contattami');
      mobileNavItems.forEach(function(element) {
        if (element.id === 'nav-home') element.textContent = window.i18n.t('nav.home', lang);
        else if (element.id === 'nav-chi-sono') element.textContent = window.i18n.t('nav.chiSono', lang);
        else if (element.id === 'nav-corsi') element.textContent = window.i18n.t('nav.corsi', lang);
        else if (element.id === 'nav-blog') element.textContent = window.i18n.t('nav.blog', lang);
        else if (element.id === 'nav-thelinuxformula') element.textContent = window.i18n.t('nav.theLinuxFormula', lang);
        else if (element.id === 'nav-testimonianze') element.textContent = window.i18n.t('nav.testimonianze', lang);
        else if (element.id === 'nav-contattami') element.textContent = window.i18n.t('nav.contattami', lang);
      });
    }

    function updateHeroTexts(lang) {
      var scopriBtn = document.querySelector('[data-scopri-corsi]');
      if (scopriBtn) {
        scopriBtn.querySelector('span').textContent = window.i18n.t('hero.scopriCorsi', lang);
      }
      
      var contattamiBtn = document.querySelector('[data-contattami]');
      if (contattamiBtn) {
        contattamiBtn.querySelector('span').textContent = window.i18n.t('hero.contattami', lang);
      }
    }

    function updateSectionTexts(lang) {
      var expertTitle = document.querySelector('[data-section-expert]');
      if (expertTitle) {
        expertTitle.textContent = window.i18n.t('sections.subjectMatterExpert', lang);
      }
      
      var insightsTitle = document.querySelector('[data-section-insights]');
      if (insightsTitle) {
        insightsTitle.textContent = window.i18n.t('sections.latestInsights', lang);
      }
      
      var broadcastTitle = document.querySelector('[data-section-broadcast]');
      if (broadcastTitle) {
        broadcastTitle.textContent = window.i18n.t('sections.broadcastChannel', lang);
      }
    }

    function updateExpertTexts(lang) {
      var experienceEl = document.querySelector('[data-expert-experience]');
      if (experienceEl) {
        experienceEl.textContent = window.i18n.t('expert.experience', lang);
      }
      
      var specialtyEl = document.querySelector('[data-expert-specialty]');
      if (specialtyEl) {
        specialtyEl.textContent = window.i18n.t('expert.specialty', lang);
      }
      
      var roleEl = document.querySelector('[data-expert-role]');
      if (roleEl) {
        roleEl.textContent = window.i18n.t('expert.roleLabel', lang);
      }
    }

    function updateInsightsTexts(lang) {
      var searchInput = document.getElementById('news-search');
      if (searchInput) {
        searchInput.placeholder = t('status.searchArticles', lang);
      }
    }

    function updateBroadcastTexts(lang) {
      // Update broadcast texts if needed
    }

    function updateFooterTexts(lang) {
      var contactForm = document.getElementById('contact-form');
      if (contactForm) {
        var submitBtn = contactForm.querySelector('button[type="submit"]');
        if (submitBtn) {
          submitBtn.textContent = window.i18n.t('footer.send', lang);
        }
      }
    }

    setupLanguageSwitcher();
    initializeOfflineFirst();
    setupSearch();
    setupPushNotifications();

    // web3forms handles form submission via POST
    
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function() {
        // Silent fail
      });
    }
  } // end init()
})(); // Start initialization
