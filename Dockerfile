FROM nginx:1.28-alpine
COPY deploy/container.conf /etc/nginx/conf.d/default.conf
# .dockerignore limits this to the public website files.
COPY . /usr/share/nginx/html/
RUN rm -r /usr/share/nginx/html/deploy && nginx -t
