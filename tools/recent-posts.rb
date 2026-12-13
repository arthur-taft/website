# Asciidoctor extension: recent_posts::5[] lists the newest posts from
# posts.json (the file named by the recent-posts-json attribute), newest
# first, with a link to the full list on /blog/.
#
# used by the home page: asciidoctor -r ./tools/recent-posts.rb ...

require 'asciidoctor/extensions'
require 'cgi'
require 'json'

Asciidoctor::Extensions.register do
  block_macro :recent_posts do
    process do |parent, target, _attrs|
      doc = parent.document
      count = target.to_i
      count = 5 if count < 1
      path = doc.attr 'recent-posts-json'
      unless path && File.exist?(path)
        Asciidoctor::LoggerManager.logger.warn "recent_posts: posts.json not found (recent-posts-json=#{path})"
        next nil
      end

      posts = JSON.parse(File.read(path)).sort_by { |p| p['date'].to_s }.reverse.first(count)
      h = ->(text) { CGI.escapeHTML(text.to_s) }
      rows = posts.map do |p|
        %(<li class="home-post"><span class="home-post-date">#{h[p['date']]}</span>) +
          %(<a class="home-post-title" href="#{h[p['url']]}">#{h[p['title']]}</a></li>)
      end
      html = %(<ul class="home-posts">#{rows.join}</ul>) +
             %(<p class="home-more"><a href="/blog/">all posts &rarr;</a></p>)
      create_pass_block parent, html, {}, subs: nil
    end
  end
end
